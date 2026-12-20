# Rattle Quant

**Can a spot ledger reject every invalid fill without rejecting a valid one?**

An open-source research project by [SharkQuant](https://sharkv2.com/) exploring financial accounting with [Rattle and AnTT](https://github.com/anthropics/rattle). Independent of Anthropic.

[Ledger contract](SPEC.md) · [Test vectors](vectors.json) · [Rattle prototype](rattle/src/lib.rt) · [中文](README.zh-CN.md)

## A trade at the integer limit

Suppose cash already equals the largest unsigned 64-bit value. Sell one unit for one tick and pay one tick in fees. Cash stays unchanged. A calculator that adds proceeds before deducting fees may overflow and reject this valid sale.

The [reference model](ledger.mjs) uses arbitrary-precision intermediates. The experimental Rattle implementation nets the fee first and checks each operation before it changes the balance. Both target the same [contract](SPEC.md).

## Try it

With Node.js 20 or later, run from the repository root. No package installation or exchange keys are needed.

```sh
node test.mjs
node example.mjs
```

The example uses synthetic fills. All amounts are integer ticks.

| Sequence | Fill | Gross | Fee | Cash | Inventory |
| ---: | --- | ---: | ---: | ---: | ---: |
| 0 | Opening balance | — | — | 1000 | 0 |
| 1 | Buy 2 | 500 | 3 | 497 | 2 |
| 2 | Sell 1 | 350 | 2 | 845 | 1 |
| 3 | Sell 1 | 300 | 1 | 1144 | 0 |

Replay stops at the first rejected fill and returns its zero-based index plus the last accepted state. See [example.mjs](example.mjs) for a duplicate sequence.

## Evidence and limits

| Component | Current evidence |
| --- | --- |
| JavaScript reference | 15 fixtures, 7,350 small-domain cases, 7 malformed inputs and replay checks |
| Rattle port | Draft source. Compilation and cross-language comparison pending |
| AnTT | Proof obligations documented. No machine-checked proof yet |

The model accepts already executed fills for one spot pair. It cannot establish that a fill was realistic, a fee was quoted correctly or a strategy will make money. Use synthetic inputs for research only. See the upstream [trust assumptions](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md).

## Contribute

A useful first contribution is a minimal counterexample with the starting state, one fill and the expected outcome. See [contributing](CONTRIBUTING.md) for the proof plan and review checklist.

[MIT license](LICENSE)
