# Roadmap

This is an independent, public research project. All committed inputs are synthetic; real market data, internal implementations, credentials and production state are out of scope. Status labels follow [EVIDENCE.md](EVIDENCE.md): `passed`, `failed`, `incomplete`, `unsupported`, `error`.

## Milestones

| Milestone | Scope | Acceptance | Status |
| --- | --- | --- | --- |
| P0a | Pin the toolchain and make proofs reproducible | Pinned Rattle revision and Bazel build; official example runs; minimal balance contract is machine-checked; a false postcondition is rejected | `passed` |
| P0b.1 | Spot ledger step v0.1 | Single-step cash and inventory contract is machine-checked; synthetic comparison shows zero differences on the covered domain | `passed` |
| P0b.2 | Cost basis and realized P&L v0.2 | Integer fee, rounding, partial-close remainder and flat-reset rules are frozen; single-step contract is machine-checked; synthetic reference and cross-language comparison agree | `passed` |
| P0b.3 | Replay sequence properties | Accepted-prefix invariants and first-rejection behavior are stated and machine-checked | `passed` |
| P0b.4 | Frozen replay adapter comparison | A private, read-only exporter feeds a whole normalized batch to an isolated Rattle process; per-event differences and completeness manifest are reported; missing or truncated input is never green; default off and manual offline trigger only | `passed` (public runner 23 checks and controlled synthetic downstream exporter check; private production batches stay outside this repository) |
| P0c.1 | Time visibility reference | UTC boundary, close and actual availability checks, gaps without backfill, weekly schedules and future-bar leak detection pass synthetic tests | `passed` (v0.2 adds explicit sessions, duplicate/out-of-order normalization and multi-period snapshots; 43 synthetic cases) |
| P0c.2 | Time visibility proof and private alignment | Selector properties are machine-checked or scope is explicitly marked unsupported; private decision traces are compared, including decision totals, entry counts and truncation flags | `passed` (40 selector theorems in v0.2, including sessions and multi-period selection; controlled synthetic downstream trace-alignment check; private production traces stay outside this repository) |
| P1 | Execution accounting expansion | Fees, slippage and order-quantity conservation first; then offline limit, partial fill, cancellation and risk-limit checks | `passed` (offline execution v0.1 and order lifecycle v0.1; single-order scope only, extended by P2.2) |
| P1.1 | Synthetic benchmark, replay stability and fault injection | Same-host, same-build-mode, same-data, single-thread comparison of Python baseline/optimized, Rust and Rattle on million fills, three years of 4h/1m bars and 1000 parameter sets; report kernel vs end-to-end I/O, P50/P95/P99, CPU seconds, peak memory and failure rate; repeat long replay and inject faults; run longer soak with resource observation | `passed` (recorded single-host synthetic run in `bench/results/2026-12-22-synthetic.json`, 672 attempts / 0 failures; 1,000,000-fill replay x3 identical digests; 5,000,000-fill soak x3 identical digests with 0 failures and bounded peak RSS in `bench/results/2026-12-22-soak.json`; 10 fault cases detected; general performance claims outside recorded environment remain `unsupported`) |
| P2.1 | Cross-module composition proofs | Connect order lifecycle, execution accounting and cost ledger with machine-checked refinement, replay, conservation, risk and cancellation properties | `passed` (19 AnTT theorems in `rattle/compose/proofs/Refinement.antt`; scope one offline order and one spot ledger) |
| P2.2 | Amendments, multi-order account and settlement snapshot | Extend the offline order model with amend/cancel-replace, an aggregate gross-notional cap over multiple orders, non-interference and a read-only settlement summary; prove the properties and check a synthetic reference | `passed` (48 AnTT theorems in `rattle/account/proofs/`; JS reference 8 amendment fixtures, 432 amendment and 36 account small-domain cases; proof-only crate, gross-notional cap and snapshot totals only) |
| P2.3 | Time visibility sessions and multi-period selection | Add explicit trading-session intervals, duplicate/out-of-order bar normalization and multi-period subscription snapshots; prove calendar and insertion properties | `passed` (24 additional AnTT theorems, 40 total; 43 synthetic cases; sessions are caller-supplied intervals, not an exchange calendar service) |
| P2.4 | Engineering and communication | Run pure Node checks in CI without credentials; provide contributor templates, preview card and a first release | `passed` (GitHub Actions on Node 20/22; minimal-counterexample and PR templates; release/tag and preview asset) |

## Near-term plan

1. ~~Freeze the v0.2 cost and realized P&L contract in [SPEC_COST.md](SPEC_COST.md)~~ (done; see EVIDENCE.md for scope).
2. ~~Extend the mathematical model and the Rattle step, then machine-check acceptance, exact state updates, cost overflow rejection and signed realized P&L bounds.~~ (done; single-step only).
3. ~~Add a JavaScript reference, synthetic fixtures, small-domain checks and cross-language comparison through an unproved harness.~~ (done; 22 fixtures, 28,800 small-domain cases, 13,856 cross-language comparisons, zero differences).
4. ~~Prove accepted-sequence properties (accepted-prefix decomposition, sequence increment, first-rejection uniqueness/stability and exact pre-rejection state).~~ (done; 14 AnTT theorems machine-checked in `rattle/cost/proofs/Replay.antt`).
5. ~~Build the generic whole-batch comparison runner with completeness manifest and manual offline trigger.~~ (done; the downstream private read-only exporter is exercised on synthetic input outside this repository, while production batches remain outside).
6. ~~Reproduce the build in a clean clone with a fresh Bazel output root.~~ (done on two x86_64 Linux hosts: original host 134 actions / 362.5 s; second host fresh clone and fresh output root, all nine targets in 359 s wall; all checks and comparisons zero differences).
7. ~~Compare private time decision traces (decision totals, entry counts and truncation flags) outside this repository; keep only generic specs and synthetic checks public.~~ (done for controlled synthetic traces; private production traces remain outside this repository).
8. ~~Freeze execution accounting v0.1 in [SPEC_EXEC.md](SPEC_EXEC.md) with order-quantity conservation, fee accumulation and reference-price slippage; add the JavaScript reference, 17 fixtures, 13,824 small-domain checks, 72 malformed-input checks, the Rattle step contract, 3 AnTT conservation theorems and 13,841 cross-language comparisons.~~ (done; zero differences).
9. ~~Freeze offline order lifecycle v0.1 in [SPEC_ORDER.md](SPEC_ORDER.md) with limit-price checks, partial fills, cancellation and a per-order maximum gross notional; add the JavaScript reference, 21 fill and 7 cancellation fixtures, 62,208 fill and 36 cancellation small-domain cases, 95 malformed-input checks, Rattle `step` and `cancel` contracts, 6 AnTT conservation theorems and 62,272 cross-language comparisons.~~ (done; zero differences).
10. ~~Prove order fill replay sequence properties: accepted-prefix decomposition, index lookup, cumulative filled/risk/monotonicity invariants, first-rejection uniqueness and suffix stability, and exact pre-rejection state.~~ (done; 16 AnTT theorems in `rattle/order/proofs/Replay.antt`).
11. ~~Build the deterministic synthetic benchmark runner for Python baseline/optimized, Rust and Rattle on million fills, three-year 4h/1m bars and 1000 parameter sets; measure kernel vs end-to-end I/O separately with P50/P95/P99, throughput, CPU seconds, peak memory, failure rate and oracle verification; record environment and raw samples.~~ (done; single-host single-thread run `passed`, 672 attempts, 0 failures, recorded in `bench/results/2026-12-22-synthetic.json`, methodology in `bench/README.md`).
12. ~~Add long-duration replay stability and fault-injection checks for the compiled Rattle cost harness.~~ (done; 1,000,000 synthetic fills repeated 3 times with identical SHA256 output digests; 10 fault-injection cases matched reference rejections and corrupted output detected).
13. ~~Extend stability checks to a longer synthetic soak with resource observation.~~ (done; 5,000,000 fills repeated 3 times with identical output digests, 0 failures, per-run wall/CPU/peak RSS recorded and bounded RSS verified in `bench/results/2026-12-22-soak.json`).
14. ~~Prove cross-module composition between order lifecycle, execution accounting and cost ledger.~~ (done; 19 AnTT theorems covering projection refinement, combined replay projections, sequence/quantity accounting, remaining and risk invariants, and cancellation).
15. ~~Add credential-free Node CI, contribution templates, preview card and first release.~~ (done; GitHub Actions matrix on Node 20/22, issue/PR templates, `.github/social-preview.png`, `v0.1.0` release).
16. ~~Extend the order and account model: cancel-replace amendments, a multi-order ledger, aggregate gross-notional cap, non-interference and a read-only settlement snapshot, with AnTT theorems and a JavaScript reference.~~ (done; 48 AnTT theorems in `rattle/account/proofs/`, 8 amendment fixtures, 432 amendment and 36 account small-domain cases; proof-only crate, cap and totals only).
17. ~~Enhance the time visibility model: explicit trading-session calendar, duplicate and out-of-order bars, multi-period subscription snapshots and selector composition properties.~~ (done; 24 additional AnTT theorems for 40 total and 43 synthetic cases; sessions are caller-supplied intervals and no exchange calendar database is bundled).

## Public and private boundary

- This repository keeps generic specs, synthetic vectors, reference algorithms, Rattle/AnTT sources, check scripts and reproducible benchmarks.
- A downstream private adapter may export frozen research batches and compare results, but its implementation, internal logs, real data and private paths stay outside this repository.
- Any adapter, wire parser, isolation layer or compiler itself is outside the machine-checked theorem unless separately stated.
- No step may alter live risk controls, matching, order routing or account state.

## Non-goals

- Proving that a fill is realistic, that an exchange fee is correct, or that a strategy is profitable.
- Live trading, order matching, credentials or production-state mutation.
- Claiming performance numbers without a measured run on the recorded hardware, build mode, synthetic data and thread count.
