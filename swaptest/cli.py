"""Command line: swaptest suite.yaml [--json report.json]"""

import argparse
import json
import os
import sys

import yaml

from .adapters import build_target
from .core import PASS, SuiteError, load_suite, run_suite, succeeded, summarize


def main(argv=None):
    parser = argparse.ArgumentParser(
        prog="swaptest",
        description="Check whether an AI app really uses the context you give it.",
    )
    parser.add_argument("suite", help="path to a YAML suite file (run only files you trust)")
    parser.add_argument("--json", metavar="FILE", help="also write a JSON report")
    args = parser.parse_args(argv)

    try:
        suite = load_suite(args.suite)
        ask = build_target(suite["target"], os.path.dirname(os.path.abspath(args.suite)))
    except (OSError, yaml.YAMLError, SuiteError, ImportError, AttributeError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 2

    results = run_suite(suite, ask)
    for result in results:
        print(f"{result.verdict:14} {result.name}")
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
