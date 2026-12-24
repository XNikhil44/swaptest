"""Command line: swaptest suite.yaml [--repeat N] [--json report.json]"""

import argparse
import json
import os
import sys

import yaml

from . import __version__
from .adapters import build_target
from .core import PASS, SuiteError, load_suite, run_suite, succeeded, summarize


STARTER = """# Run with: swaptest {name}
# Replace the target with your own app. See https://github.com/XNikhil44/swaptest
target:
  type: python
  function: swaptest.demo:reads_context

cases:
  - name: deadline
    question: What is the application deadline?
    context: "The application deadline is 15 March. Forms are submitted online."
    swap: {{from: "15 March", to: "25 March"}}
    expect: {{before: "15 March", after: "25 March"}}
"""


def _write_starter(path):
    try:
        with open(path, "x", encoding="utf-8") as handle:  # never overwrite
            handle.write(STARTER.format(name=path))
    except OSError as error:
        print(f"error: {error}", file=sys.stderr)
        return 2
    print(f"Created {path}. Now run: swaptest {path}")
    return 0


def _positive(text):
    number = int(text)
    if number < 1:
        raise argparse.ArgumentTypeError("must be 1 or more")
    return number


def main(argv=None):
    parser = argparse.ArgumentParser(
        prog="swaptest",
        description="Check whether an AI app really uses the context you give it.",
    )
    parser.add_argument("suite", nargs="?", help="path to a YAML suite file (run only files you trust)")
    parser.add_argument("--init", metavar="FILE", help="create a starter suite file and exit")
    parser.add_argument("--version", action="version", version=f"swaptest {__version__}")
    parser.add_argument("--json", metavar="FILE", help="also write a JSON report")
    parser.add_argument("--repeat", type=_positive, default=1, metavar="N",
                        help="run each case N times and report how often it passed")
    args = parser.parse_args(argv)
    if args.init:
        return _write_starter(args.init)
    if not args.suite:
        parser.error("give a suite file, or create one with --init FILE")

    try:
        suite = load_suite(args.suite)
        ask = build_target(suite["target"], os.path.dirname(os.path.abspath(args.suite)))
    except (OSError, yaml.YAMLError, SuiteError, ImportError, AttributeError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 2

    results = run_suite(suite, ask, args.repeat)
    for result in results:
        rate = ""
        if result.runs:
            rate = f"  (passed {result.runs.get(PASS, 0)}/{args.repeat}"
            failed = ", ".join(f"{v}: {n}" for v, n in result.runs.items() if v != PASS)
            rate += f"; {failed})" if failed else ")"
        print(f"{result.verdict:14} {result.name}{rate}")
        if result.verdict != PASS:
            if result.detail:
                print(f"    {result.detail}")
            else:
                print(f"    before swap: {result.before_answer[:200]}")
                print(f"    after swap:  {result.after_answer[:200]}")

    counts = summarize(results)
    others = ", ".join(f"{n}: {c}" for n, c in counts.items() if c and n != PASS)
    print(f"\n{counts[PASS]}/{len(results)} passed" + (f" | {others}" if others else ""))

    if args.json:
        report = {"summary": counts, "results": [r.to_dict() for r in results]}
        with open(args.json, "w", encoding="utf-8") as handle:
            json.dump(report, handle, indent=2, ensure_ascii=False)

    return 0 if succeeded(results) else 1


if __name__ == "__main__":
    sys.exit(main())
