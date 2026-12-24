"""Load a suite, run every case twice (original and swapped), judge the answers."""

import re
import unicodedata
from dataclasses import asdict, dataclass, field

import yaml

PASS = "PASS"                    # answer followed the context both times
IGNORED = "IGNORED"              # context changed, answer still gives the old value
WRONG = "WRONG"                  # answer changed, but not to the expected value
UNCLEAR = "UNCLEAR"              # swapped answer mentions both old and new values
BASELINE_FAIL = "BASELINE_FAIL"  # wrong before the swap, so the case proves nothing
ERROR = "ERROR"                  # the app could not be called
FLAKY = "FLAKY"                  # repeated runs did not agree


class SuiteError(ValueError):
    """The suite file is invalid."""


@dataclass
class Result:
    name: str
    verdict: str
    before_answer: str = ""
    after_answer: str = ""
    detail: str = ""
    runs: dict = field(default_factory=dict)  # verdict -> count, when repeated

    def to_dict(self):
        return asdict(self)


def _normalize(text):
    """Make look-alike characters equal before matching.

    Some models write non-breaking spaces or hyphens ("24\u202fMay"), which look
    the same as the plain ones but do not compare equal.
    """
    text = unicodedata.normalize("NFKC", str(text))
    text = re.sub(r"[\u2010-\u2013\u2212]", "-", text)
    return " ".join(text.split())


def mentions(answer, value):
    """Case-insensitive match that does not find '5 March' inside '15 March'."""
    pattern = r"(?<!\w)" + re.escape(_normalize(value)) + r"(?!\w)"
    return re.search(pattern, _normalize(answer), re.IGNORECASE) is not None


def judge(before_answer, after_answer, old, new):
    if not mentions(before_answer, old):
        return BASELINE_FAIL
    has_old, has_new = mentions(after_answer, old), mentions(after_answer, new)
    if has_new and not has_old:
        return PASS
    if has_new and has_old:
        return UNCLEAR
    return IGNORED if has_old else WRONG


def load_suite(path):
    with open(path, encoding="utf-8") as handle:
        suite = yaml.safe_load(handle)
    if not isinstance(suite, dict) or not isinstance(suite.get("target"), dict):
        raise SuiteError("suite needs a 'target' section")
    cases = suite.get("cases")
    if not isinstance(cases, list) or not cases:
        raise SuiteError("suite needs a non-empty 'cases' list")
    for number, case in enumerate(cases, 1):
        _check_case(number, case)
    return suite


def _check_case(number, case):
    label = f"case {number}"
    if not isinstance(case, dict):
        raise SuiteError(f"{label} must be a mapping")
    for key in ("name", "question", "context", "swap", "expect"):
        if key not in case:
            raise SuiteError(f"{label} is missing '{key}'")
    for section, keys in (("swap", ("from", "to")), ("expect", ("before", "after"))):
        value = case[section]
        if not isinstance(value, dict) or any(not str(value.get(k, "")).strip() for k in keys):
            raise SuiteError(f"{label}: '{section}' needs non-empty {' and '.join(keys)}")
    if str(case["swap"]["from"]) not in str(case["context"]):
        raise SuiteError(f"{label}: swap.from is not in the context")


def run_case(case, ask):
    """ask(question, context) -> answer string."""
    context = str(case["context"])
    swapped = context.replace(str(case["swap"]["from"]), str(case["swap"]["to"]))
    try:
        before = str(ask(case["question"], context))
        after = str(ask(case["question"], swapped))
    except Exception as error:  # one broken case must not stop the run
        return Result(case["name"], ERROR, detail=f"{type(error).__name__}: {error}")
    verdict = judge(before, after, case["expect"]["before"], case["expect"]["after"])
    return Result(case["name"], verdict, before, after)


def run_repeated(case, ask, repeat):
    """Run one case several times. It passes only if every run passes."""
    if repeat == 1:
        return run_case(case, ask)
    attempts = [run_case(case, ask) for _ in range(repeat)]
    runs = {}
    for attempt in attempts:
        runs[attempt.verdict] = runs.get(attempt.verdict, 0) + 1
    # Show the answers of the first run that failed, if any did.
    shown = next((a for a in attempts if a.verdict != PASS), attempts[0])
    verdict = shown.verdict if len(runs) == 1 else FLAKY
    return Result(shown.name, verdict, shown.before_answer, shown.after_answer,
                  shown.detail, runs)


def run_suite(suite, ask, repeat=1):
    return [run_repeated(case, ask, repeat) for case in suite["cases"]]


def summarize(results):
    counts = {v: 0 for v in (PASS, IGNORED, WRONG, UNCLEAR, BASELINE_FAIL, ERROR, FLAKY)}
    for result in results:
        counts[result.verdict] += 1
    return counts


def succeeded(results):
    """True only if every case passed. An inconclusive run is not a success."""
    return bool(results) and all(r.verdict == PASS for r in results)
