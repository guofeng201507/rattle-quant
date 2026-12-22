# Rattle Quant

**Can a spot ledger reject every invalid fill without rejecting a valid one?**

An open-source research project by [SharkQuant](https://trade.sharkv2.com/home) exploring financial accounting with [Rattle and AnTT](https://github.com/anthropics/rattle). Independent of Anthropic.

[Ledger contract](SPEC.md) · [Cost and realized P&L](SPEC_COST.md) · [Time visibility](SPEC_TIME.md) · [Execution accounting](SPEC_EXEC.md) · [Offline order lifecycle](SPEC_ORDER.md) · [Order amendments and account model](SPEC_ACCOUNT.md) · [Cross-module composition](SPEC_COMPOSE.md) · [Benchmark protocol](bench/README.md) · [Roadmap](ROADMAP.md) · [Evidence](EVIDENCE.md) · [Test vectors](vectors.json) · [Cost vectors](vectors-cost.json) · [Execution vectors](vectors-exec.json) · [Order vectors](vectors-order.json) · [Rattle prototype](rattle/src/lib.rt) · [中文](README.zh-CN.md)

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

## Cost basis and realized P&L

The [v0.2 contract](SPEC_COST.md) adds total cost basis (buy fees included) and signed cumulative realized P&L. A partial close removes `floor(cost * qty / units)` and keeps the remainder in the open position; a full close resets cost to zero. Run `node test.mjs` for the 22 cost fixtures, 28,800 small-domain cases and malformed-input checks, or `node compare-cost.mjs` after building the Rattle harness for 13,856 cross-language comparisons. `node batch-checks.mjs` manually runs the public whole-batch runner and completeness-manifest checks on a synthetic batch. A downstream private exporter was exercised on synthetic input and produced a complete batch with zero comparison differences; its implementation, production batches and logs stay outside this repository.

## Time visibility

The [time visibility model v0.2](SPEC_TIME.md) selects only bars that have closed and are actually available by the UTC decision boundary, without filling gaps from later bars. It adds explicit session calendars, deterministic duplicate/out-of-order normalization and multi-period subscription snapshots. Run `node visibility-checks.mjs` for the 43 synthetic cases, or `node test.mjs` for both ledger and visibility checks. The proved `//rattle/time:time_visibility` target checks 40 AnTT selector theorems (16 visibility and 24 calendar/selection-composition properties).

## Execution accounting

The [execution accounting v0.1 contract](SPEC_EXEC.md) covers aggregate fills for one order: order-quantity conservation, cumulative fees and slippage relative to a fixed reference price. Run `node test.mjs` for the 17 execution fixtures, 13,824 small-domain cases and malformed-input checks, or `node compare-exec.mjs` after building the Rattle harness for 13,841 cross-language comparisons.

## Offline order lifecycle

The [order lifecycle v0.1 contract](SPEC_ORDER.md) adds limit-price fills, partial fills, cancellation and a per-order maximum gross notional. Run `node test.mjs` for the 21 fill and 7 cancellation fixtures, 62,208 fill and 36 cancellation small-domain cases and malformed-input checks, or `node compare-order.mjs` after building the Rattle harness for 62,272 cross-language comparisons.

## Order amendments and account model

The [account model v0.1 contract](SPEC_ACCOUNT.md) extends the order lifecycle with cancel-replace amendments, a multi-order account with an aggregate gross-notional cap, non-interference between orders and a read-only settlement snapshot of total filled quantity, gross, fees and reference notional. The proof-only `//rattle/account:account_ledger` target checks 48 AnTT theorems (16 amendment and 32 account properties). The JavaScript reference adds 8 amendment fixtures, 432 amendment and 36 account small-domain cases. The account cap is a gross-notional cap only, and settlement is a snapshot with no cash or inventory posting, buying power or position-level risk.

## Cross-module composition

The [composition v0.1 contract](SPEC_COMPOSE.md) connects the order lifecycle, execution accounting and cost ledger in one model. The `//rattle/compose:composition` target machine-checks 19 AnTT theorems: order fills refine execution-accounting fills with commuting updates and replay folds; combined order and ledger replay advances sequence numbers, accumulates filled quantity, conserves remaining quantity, preserves the per-order risk limit and projects back to each component; and cancellation closes the order without changing the ledger. Wiring, matching, multiple orders and settlement remain out of scope here.

## Synthetic benchmarks and stability

The [benchmark protocol](bench/README.md) measures the same generated synthetic inputs with Python baseline, optimized Python, Rust and Rattle single-threaded implementations, separately reporting pure kernel time and end-to-end I/O time with P50/P95/P99 latencies, throughput, CPU seconds, peak memory and repeated failure rate. The recorded single-host run is [results/2026-12-22-synthetic.json](bench/results/2026-12-22-synthetic.json): 4 implementations x 4 workloads x 2 phases, 672 attempts, 0 failures, all results verified against the JavaScript oracle. Run `node bench/run-benchmarks.mjs --repeats 20 --warmups 1` to reproduce on a matching environment. `node stability-checks.mjs` replays 1,000,000 synthetic fills three times through the compiled Rattle cost harness with identical SHA256 output digests and runs 10 synthetic fault-injection cases, detecting corrupted output. `node soak-checks.mjs` extends this to 5,000,000 synthetic fills repeated three times with per-run wall time, CPU seconds, peak RSS and identical output digests; the recorded result is [results/2026-12-22-soak.json](bench/results/2026-12-22-soak.json) (peak RSS 401,408 bytes on all runs, 0 failures). Figures are synthetic and specific to the recorded host, build modes, data and thread count.

## Evidence and limits

| Component | Current evidence |
| --- | --- |
| JavaScript ledger reference | 15 fixtures, 7,350 small-domain cases, 7 malformed inputs and replay checks |
| JavaScript cost ledger reference | 22 fixtures, 28,800 small-domain cases, 34 malformed inputs and replay/first-rejection checks |
| Time visibility reference | 43 synthetic UTC cases covering 1m/1h/4h/1d, equality, cross-day, gaps, weekly schedules, delayed availability, explicit sessions, duplicate/out-of-order bars, multi-period snapshots and future-bar leak detection |
| Rattle spot ledger | Full proved build passes; 7,374 synthetic step comparisons against the JS reference with zero differences through an unproved harness |
| Rattle cost ledger | Full proved build passes; 13,856 synthetic step comparisons against the JS reference with zero differences through an unproved harness |
| Rattle time visibility | Full proved build passes; `boundary` and `is_visible` contracts plus 40 AnTT selector theorems (16 visibility and 24 calendar/session, selection-composition and insertion properties) |
| Whole-batch runner (public) | 33 synthetic checks via `node batch-checks.mjs`: valid batch zero differences through Rattle harness; missing, truncated, manifest-mismatched, truncated-output, wrong-output, timeout, signal-crash and malformed-event input never passes; manual `--offline` CLI trigger required |
| Downstream adapters (outside repo) | Controlled synthetic checks: read-only batch exporter produced a complete 1-case/2-event batch (`5ef68fd4…`) with zero differences via the isolated Rattle cost harness; decision-trace aligner checked 2 decisions (1 order, 1 no-order), 0 future leaks, 0 catalog mismatches; missing, truncated or unavailable input never passes; 18 adapter unit tests |
| JavaScript execution reference | 17 fixtures, 13,824 small-domain cases, 72 malformed inputs and replay/first-rejection checks |
| Rattle execution ledger | Full proved build passes; 13,841 synthetic step comparisons against the JS reference with zero differences through an unproved harness; 3 AnTT conservation theorems |
| JavaScript order reference | 21 fill and 7 cancel fixtures, 62,208 fill and 36 cancel small-domain cases, 95 malformed inputs and replay/first-rejection checks |
| Rattle order ledger | Full proved build passes; `step` and `cancel` contracts; 22 AnTT theorems (6 conservation and 16 replay sequence properties); 62,272 synthetic comparisons against the JS reference with zero differences through an unproved harness |
| JavaScript account reference | 8 amendment fixtures, 432 amendment and 36 account small-domain cases, aggregate settlement, replay rejection and malformed-input checks |
| Rattle account model | Proof-only target passes; 48 AnTT theorems (16 amendment and 32 account properties) covering field replacement, indexed updates, aggregate cap, non-interference, cancellation and settlement totals; gross-notional cap and snapshot totals only |
| Cross-module composition | Full proved build passes; 19 AnTT theorems for order-to-execution refinement and combined order/cost-ledger replay, conservation, risk and cancellation properties; scope is one order and one ledger |
| Synthetic benchmark and stability | Same-host single-thread synthetic benchmark completed with 672 attempts and 0 failures across four implementations, four workloads and kernel/end-to-end phases; 1,000,000-fill long replay repeated three times with identical SHA256 digests; 5,000,000-fill soak repeated three times with identical digests, 0 failures and bounded peak RSS (401,408 bytes) across all runs; 10 fault-injection cases matched the reference and corrupted output was detected |
| AnTT | Machine-checked single-step `step` contracts for v0.1, v0.2, execution accounting and order fills/cancellation, order `cancel` contract, 14 cost replay theorems, 16 order replay theorems, 3 execution and 6 order conservation theorems, 19 cross-module composition theorems, 48 account model theorems, 40 time selector theorems, and minimal balance contract; a deliberately false postcondition was rejected |
| Clean reproduction | Nine proved targets built from fresh clones and fresh Bazel output roots on two independent x86_64 Linux hosts; all Node checks, 7,374 + 13,856 + 13,841 + 62,272 cross-language comparisons and batch checks passed with zero differences; later composition, account and expanded time targets were built on the original host |

Rattle selector properties are machine-checked; controlled synthetic checks of a downstream batch exporter and decision-trace aligner passed outside this repository. Private production batches and traces are not committed, and adapters and wire decoding are outside the proof boundary. Benchmark figures are synthetic single-host measurements, not general performance claims. See [EVIDENCE.md](EVIDENCE.md) for exact scope, hashes, build commands, timings and uncovered items. The model accepts already executed fills for one spot pair; the account extension caps aggregate gross notional and summarizes settlement totals without posting cash or inventory. It cannot establish that a fill was realistic, a fee was quoted correctly or a strategy will make money. The time selector does not stop an arbitrary strategy from bypassing its data entry point, and its sessions are caller-supplied intervals rather than an exchange calendar service. Use synthetic inputs for research only. See the upstream [trust assumptions](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md).

## Contribute

A useful first contribution is a minimal counterexample with the starting state, one fill and the expected outcome; use the minimal-counterexample issue template. Pure Node checks run in GitHub Actions on Node 20 and 22 without credentials or private data. See [contributing](CONTRIBUTING.md) for the proof plan, review checklist and preview-card location.

[MIT license](LICENSE)
