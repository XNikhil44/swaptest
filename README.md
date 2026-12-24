# SwapTest

[![PyPI](https://img.shields.io/pypi/v/swaptest)](https://pypi.org/project/swaptest/) [![CI](https://github.com/XNikhil44/swaptest/actions/workflows/ci.yml/badge.svg)](https://github.com/XNikhil44/swaptest/actions/workflows/ci.yml)

**Does your AI app really use the context you give it, or does it just guess?**

SwapTest asks your app a question, changes one fact in the context, and asks again.
If the answer does not follow the change, you have found a problem that a single
correct answer would have hidden.

```
context: "The deadline is 15 March."  ->  "15 March"
context: "The deadline is 25 March."  ->  "15 March"   IGNORED
```

## Install

```bash
pip install swaptest
```

## Try it (no API key)

```bash
swaptest --init starter.yaml
swaptest starter.yaml
```

If the `swaptest` command is not found, use `python -m swaptest` instead.

From a clone of this repository you can also run the examples:

```bash
swaptest examples/good.yaml   # a bot that reads the context: 3/3 pass
swaptest examples/bad.yaml    # a bot that answers from memory: 0/3 pass
```

## Browser playground

**Live:** https://xnikhil44.github.io/swaptest/ (try single cases without installing anything).
See the [playground notes](https://github.com/XNikhil44/swaptest/blob/main/frontend/README.md).

## Repeat runs

Models can answer differently each time. Run every case several times:

```bash
swaptest examples/good.yaml --repeat 5
```

```
PASS           deadline  (passed 5/5)
```

A case passes only if all runs pass. Mixed outcomes are reported as `FLAKY`.
Each run calls your app twice, so watch your API rate limits.

## Test your own app

Write a YAML file:

```yaml
target:
  type: http
  url: http://localhost:8000/ask
cases:
  - name: deadline
    question: What is the application deadline?
    context: "The application deadline is 15 March."
    swap: {from: "15 March", to: "25 March"}
    expect: {before: "15 March", after: "25 March"}
```

| `target.type` | Needs | How your app is called |
| --- | --- | --- |
| `python` | `function: module:name` | `name(question, context)`; module sits next to the YAML file |
| `command` | `command` | JSON on stdin, answer on stdout |
| `http` | `url` | POSTs `{"question", "context"}`, reads `answer` (`answer_field` to change) |
| `openai` | `model` | Any OpenAI-compatible API; key from `OPENAI_API_KEY` (`api_key_env` to change) |

Run only suite files you trust: `python` and `command` targets execute code.

## Verdicts

| Verdict | Meaning |
| --- | --- |
| `PASS` | Answer followed the context before and after the swap |
| `IGNORED` | Context changed, answer kept the old value |
| `WRONG` | Answer changed to something unexpected |
| `UNCLEAR` | Answer mentions both values, check it yourself |
| `BASELINE_FAIL` | Wrong even before the swap, so the case proves nothing |
| `ERROR` | The app could not be called |
| `FLAKY` | With `--repeat`, the runs did not agree |

Exit code is `0` only when every case passes, `1` otherwise, `2` for a bad suite file.
This makes it usable in CI.

## Limitations

- Matching is exact text (case-insensitive). "25th March" will not match "25 March".
- Each case runs once unless you pass `--repeat`.
- Your app must accept the context as input. Apps that only read their own index
  need a small wrapper.
- Tried on real models only with a handful of small cases.

## Roadmap

- [x] Repeat each case and report a rate
- [x] Package and browser playground
- [ ] Flexible matching for dates and numbers
- [ ] 30 hand-written cases and a comparison of 3 models
- [ ] Ready-made GitHub Action

## Related work

Benchmarks such as [FaithEval](https://github.com/SalesforceAIResearch/FaithEval)
already test models with counterfactual contexts. SwapTest is aimed at testing
*your own app* with *your own cases*.

## License

MIT
