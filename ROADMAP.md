# Roadmap

This is an independent, public research project. All committed inputs are synthetic; real market data, internal implementations, credentials and production state are out of scope. Status labels follow [EVIDENCE.md](EVIDENCE.md): `passed`, `failed`, `incomplete`, `unsupported`, `error`.

## Milestones

| Milestone | Scope | Acceptance | Status |
| --- | --- | --- | --- |
| P0a | Pin the toolchain and make proofs reproducible | Pinned Rattle revision and Bazel build; official example runs; minimal balance contract is machine-checked; a false postcondition is rejected | `passed` |
| P0b.1 | Spot ledger step v0.1 | Single-step cash and inventory contract is machine-checked; synthetic comparison shows zero differences on the covered domain | `passed` |
| P0b.2 | Cost basis and realized P&L v0.2 | Integer fee, rounding, partial-close remainder and flat-reset rules are frozen; single-step contract is machine-checked; synthetic reference and cross-language comparison agree | `passed` |
| P0b.3 | Replay sequence properties | Accepted-prefix invariants and first-rejection behavior are stated and machine-checked | `passed` |
| P0b.4 | Frozen replay adapter comparison | A private, read-only exporter feeds a whole normalized batch to an isolated Rattle process; per-event differences and completeness manifest are reported; missing or truncated input is never green; default off and manual offline trigger only | `incomplete` (public batch runner `passed`; private exporter pending) |
| P0c.1 | Time visibility reference | UTC boundary, close and actual availability checks, gaps without backfill, weekly schedules and future-bar leak detection pass synthetic tests | `passed` |
| P0c.2 | Time visibility proof and private alignment | Selector properties are machine-checked or scope is explicitly marked unsupported; private decision traces are compared, including decision totals, entry counts and truncation flags | `incomplete` (selector proof `passed`; private trace alignment pending) |
| P1 | Execution accounting expansion | Fees, slippage and order-quantity conservation first; then offline limit, partial fill, cancellation and risk-limit checks | `passed` (offline execution v0.1 and order lifecycle v0.1; single-order scope only) |

## Near-term plan

1. ~~Freeze the v0.2 cost and realized P&L contract in [SPEC_COST.md](SPEC_COST.md)~~ (done; see EVIDENCE.md for scope).
2. ~~Extend the mathematical model and the Rattle step, then machine-check acceptance, exact state updates, cost overflow rejection and signed realized P&L bounds.~~ (done; single-step only).
3. ~~Add a JavaScript reference, synthetic fixtures, small-domain checks and cross-language comparison through an unproved harness.~~ (done; 22 fixtures, 28,800 small-domain cases, 13,856 cross-language comparisons, zero differences).
4. ~~Prove accepted-sequence properties (accepted-prefix decomposition, sequence increment, first-rejection uniqueness/stability and exact pre-rejection state).~~ (done; 14 AnTT theorems machine-checked in `rattle/cost/proofs/Replay.antt`).
5. ~~Build the generic whole-batch comparison runner with completeness manifest and manual offline trigger.~~ (done; private read-only exporter and private frozen batches remain outside this repository).
6. ~~Reproduce the build in a clean clone with a fresh Bazel output root.~~ (done on the same host; latest run with all nine targets including P1 took 134 actions and 362.5 s, all comparisons zero differences). A second host remains pending.
7. Compare private time decision traces (decision totals, entry counts and truncation flags) outside this repository; keep only generic specs and synthetic checks public.
8. ~~Freeze execution accounting v0.1 in [SPEC_EXEC.md](SPEC_EXEC.md) with order-quantity conservation, fee accumulation and reference-price slippage; add the JavaScript reference, 17 fixtures, 13,824 small-domain checks, 72 malformed-input checks, the Rattle step contract, 3 AnTT conservation theorems and 13,841 cross-language comparisons.~~ (done; zero differences).
9. ~~Freeze offline order lifecycle v0.1 in [SPEC_ORDER.md](SPEC_ORDER.md) with limit-price checks, partial fills, cancellation and a per-order maximum gross notional; add the JavaScript reference, 21 fill and 7 cancellation fixtures, 62,208 fill and 36 cancellation small-domain cases, 95 malformed-input checks, Rattle `step` and `cancel` contracts, 6 AnTT conservation theorems and 62,272 cross-language comparisons.~~ (done; zero differences).
10. ~~Prove order fill replay sequence properties: accepted-prefix decomposition, index lookup, cumulative filled/risk/monotonicity invariants, first-rejection uniqueness and suffix stability, and exact pre-rejection state.~~ (done; 16 AnTT theorems in `rattle/order/proofs/Replay.antt`).

## Public and private boundary

- This repository keeps generic specs, synthetic vectors, reference algorithms, Rattle/AnTT sources, check scripts and reproducible benchmarks.
- A downstream private adapter may export frozen research batches and compare results, but its implementation, internal logs, real data and private paths stay outside this repository.
- Any adapter, wire parser, isolation layer or compiler itself is outside the machine-checked theorem unless separately stated.
- No step may alter live risk controls, matching, order routing or account state.

## Non-goals

- Proving that a fill is realistic, that an exchange fee is correct, or that a strategy is profitable.
- Live trading, order matching, credentials or production-state mutation.
- Claiming performance numbers before the benchmark procedure is run on identical hardware, build mode, data and thread count.
