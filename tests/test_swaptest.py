import json
import sys
from pathlib import Path

import pytest

from swaptest.adapters import build_target
from swaptest.cli import main
from swaptest.core import (BASELINE_FAIL, ERROR, FLAKY, IGNORED, PASS, UNCLEAR, WRONG,
                           SuiteError, judge, load_suite, mentions, run_case, run_suite)

EXAMPLES = Path(__file__).parent.parent / "examples"
CASE = {"name": "d", "question": "q", "context": "Due 15 March.",
        "swap": {"from": "15 March", "to": "25 March"},
        "expect": {"before": "15 March", "after": "25 March"}}


@pytest.mark.parametrize("after, verdict", [
    ("It is 25 March.", PASS),
    ("It is 15 March.", IGNORED),
    ("It is 1 April.", WRONG),
    ("Not 15 March but 25 March.", UNCLEAR),
])
def test_judge(after, verdict):
    assert judge("It is 15 March.", after, "15 March", "25 March") == verdict


def test_baseline_failure_is_not_counted_as_ignored():
    assert judge("No idea", "No idea", "15 March", "25 March") == BASELINE_FAIL


def test_mentions_respects_word_boundaries():
    assert not mentions("Due 15 March", "5 March")
    assert mentions("I like C++.", "C++")


def test_app_crash_is_reported():
    def broken(question, context):
        raise RuntimeError("boom")

    result = run_case(CASE, broken)
    assert result.verdict == ERROR and "boom" in result.detail


def test_swap_from_must_exist_in_context(tmp_path):
    path = tmp_path / "s.yaml"
    path.write_text(json.dumps({"target": {}, "cases": [{**CASE, "context": "nothing"}]}))
    with pytest.raises(SuiteError):
        load_suite(path)


def test_command_target():
    script = "import json,sys; print(json.load(sys.stdin)['context'])"
    ask = build_target({"type": "command", "command": f'"{sys.executable}" -c "{script}"'})
    assert run_case(CASE, ask).verdict == PASS


def test_examples(tmp_path):
    assert main([str(EXAMPLES / "good.yaml")]) == 0
    report = tmp_path / "r.json"
    assert main([str(EXAMPLES / "bad.yaml"), "--json", str(report)]) == 1
    assert json.loads(report.read_text())["summary"]["IGNORED"] == 3


def test_mentions_ignores_lookalike_spaces_and_hyphens():
    assert mentions("The deadline is 24\u202fMay.", "24 May")
    assert mentions("Created by Ada\u00a0Lovelace.", "Ada Lovelace")
    assert mentions("The Falcon\u20112 model.", "Falcon-2")
    assert not mentions("Due 15\u202fMarch.", "5 March")


def test_repeat_reports_flaky_runs():
    answers = iter(["15 March", "25 March", "15 March", "15 March"])
    result = run_suite({"cases": [CASE]}, lambda q, c: next(answers), repeat=2)[0]
    assert result.verdict == FLAKY
    assert result.runs == {PASS: 1, IGNORED: 1}


def test_repeat_all_pass_and_cli(capsys):
    assert main([str(EXAMPLES / "good.yaml"), "--repeat", "3"]) == 0
    assert "(passed 3/3)" in capsys.readouterr().out
    with pytest.raises(SystemExit):
        main([str(EXAMPLES / "good.yaml"), "--repeat", "0"])
