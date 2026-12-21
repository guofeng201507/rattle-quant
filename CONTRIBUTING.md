# Contributing

Use synthetic data only. Never include credentials, brokerage records or proprietary datasets. Run `node test.mjs` and include a minimal regression vector when changing behavior. For the public whole-batch runner, build `//rattle/cost_harness:cost_harness` and run `node batch-checks.mjs`; for execution accounting, build `//rattle/exec_harness:exec_harness` and run `node compare-exec.mjs`; for offline orders, build `//rattle/order_harness:order_harness` and run `node compare-order.mjs`. Private exporters and batches must stay outside this repository. Preserve the opening three example rows in vectors.json. Append new cases and update the evidence counts in both READMEs and [EVIDENCE.md](EVIDENCE.md).

## Proof plan

1. Pin an upstream Rattle revision and build the crate inside a compatible Bazel workspace. Record the exact revision, commands and diagnostics. The ledger crate builds with proofs enabled.
2. Adapt each well-formed vector to typed inputs. Map BUY to true and SELL to false. Reject invalid sides before conversion. Map None to the unchanged state. Compare both acceptance and every field against the reference.
3. Define the transition independently over mathematical integers in AnTT. Establish that every intermediate operation fits, and that acceptance is equivalent to the contract conditions. Prove the exact cash, inventory, cost and realized P&L updates and the sequence increment.
4. Check all obligations, and show that an intentionally false balance postcondition fails. Document trusted inputs and unverified adapters separately.
5. Prove the replay invariant by induction over the accepted prefix. A failure must expose the state after exactly that prefix.

Label evidence precisely. A test run, an unproved build and a checked theorem are distinct results. Current status and uncovered items are listed in [EVIDENCE.md](EVIDENCE.md). Follow the [upstream guide](https://github.com/anthropics/rattle/blob/main/rattle/docs/GUIDE.md) and keep research builds isolated.
