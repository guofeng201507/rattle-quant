# Evidence and limits

This file separates reproducible reference tests, cross-language comparisons, machine-checked theorems, and uncovered work. All inputs are synthetic. No real market data, credentials, brokerage records, or internal implementations are included.

## Status labels

- `passed`: the stated check ran and met its claim.
- `failed`: the check ran and missed its claim.
- `incomplete`: planned work exists but is not finished.
- `unsupported`: no implementation or claim is made.
- `error`: the check could not be executed.

## Environment and build

- Rattle revision: `3237c1496bb7566637d2bacf51c67d8c984d4e56` (`anthropics/rattle`, initial release).
- Compiler artifact SHA256: `f33002fbf311d44a0c1d4df229dbcbed5bdb06e401a992fb12f615fdc35747e0`; stage 4 and stage 5 builds were byte-identical. The compiler itself is not verified by a theorem; see the upstream trust model.
- Cold compiler bootstrap: 4 h 6 m 40 s wall (about 14.6 CPU-hours across stages 0-5) on x86_64 Linux with AVX2, AMD Ryzen 7 7730U (8 cores / 16 threads), 26.8 GiB usable RAM, 32 GiB swap (0 used), Ubuntu 26.04.1, Rust `nightly-2026-08-15` with `x86_64-unknown-linux-musl` target, Bazel 9.3.1. Peak single-process RSS was 7.30 GiB; the upstream build tree used about 7.4 GiB of disk.
- Platform dependencies: x86_64 Linux with AVX2, Bazel 9.3.1, a Rattle checkout matching the revision above, GNU coreutils >= 8.31 (the host's default uutils coreutils was bypassed during bootstrap with a GNU shim), and a compatible Rust nightly for bootstrapping. The checkout is supplied to Bazel with `--override_module=rattle=/path/to/rattle`; no private path is committed.
- Rattle proof-checking cost observed: the first proved build of `//rattle:balance:balance` took 269.375 s wall (268.84 s critical path) because dependency theorems (`core`, `std`, etc.) were checked first. After that cache was warm, restoring and rechecking `balance` took 2.456 s, and `bazel build //rattle:spot_ledger` took 3.105 s. Trial checks took under a second when cached.
- Source digests (SHA256):
  - `SPEC.md`: `7b89d244537ad4d2b8227c00b5391661f6bebc9172031c8a8ba92a910ccbd922`
  - `vectors.json`: `0f302cd3dba7c9ad60a6f59d6f0f1ceb5cbcb6fdfeadb98c1e7bef68cb108ff7`
  - `ledger.mjs`: `173f72d928961dd6789169826843a29a5a7ecbfae58091cd5cd9b820bebd2554`
  - `rattle/src/lib.rt`: `7deaa2b7b611cafac4f6dedb064899f05b32d8bb9611dbf8e0e61dd9f526a472`
  - `rattle/specs/Lib.antt`: `20e94d26956726606fc54f824a39532e84a657e129389bf44278b7fc88e30a17`
  - `rattle/proofs/Lib.antt`: `24e82b583806c68ea74ac941ecfc520565b0177c4fa8bf7edc2d8073eaa7659f`
  - `rattle/balance/src/lib.rt`: `21550856da16508d2d176036069f8701ccfd3dd025c7b6f6ca23e9a04e767fd8`
  - `rattle/harness/src/main.rt`: `e768c3799a57ba283aad76f0e11a33b03866784125935962f27220d44d4f183f`
  - `SPEC_COST.md`: `984f6c659e12c3f70e10bc4ba8cc07d64cf933779525089dafb4b96692a14622`
  - `vectors-cost.json`: `a702798fcf220aed5b067b0326dd8053c4bbe1efcc64e4550406073633d947c9`
  - `cost-ledger.mjs`: `7d8b9b40a76bf8f11736d10d9d70d17f71ba29427369791847cece544980d363`
  - `cost-checks.mjs`: `ead3b8c4bfeae0993ed62e1e64ef37ef2cdb107503fdcf76201219a1fae38527`
  - `compare-cost.mjs`: `bce0827437a973530029be5b64c707d21a9d6c4f479ae2ed053e6f72763fe99e`
  - `compare-batch.mjs`: `5414f7a6d415819a592c4a4fe0f8d449c53a9df836a1d6bdff67646e2bc697c5`
  - `batch-checks.mjs`: `6ac9dabd47cf09b5d3a690af35ec4c3d51ce31c3fcce86676b5cae6a0de5e3a7`
  - `batch-synthetic.json`: `03fb1bb62a351067f51b771bbb43345e0faf5955577068f1d0b0fee08333bb88`
  - `stability-checks.mjs`: `4856d67a4304bab762b90b23a6b1e3c11abab9e4d72dd23e2416c1d2abd96c94`
  - `soak-checks.mjs`: `770a916dc5fb0570920033ed8745ae47dcbbc0dd002827192f628cd7727fe90e`
  - `bench/workloads.mjs`: `57b7ab9e9a2b99d4eec897567258592810ea597a2dd6e1befa3f187badd30762`
  - `bench/run-benchmarks.mjs`: `8f1fe62a1fde1fba47266c663d478be6fbceabfe73e0d29ead44f43dfc37eab6`
  - `bench/python/baseline.py`: `9f981443961211ea2a5104b7cfba8b4edeed51dc15c3dc4b8e11d3d34016b8a3`
  - `bench/python/optimized.py`: `14ac7b3045e1274260d3b8022a0138329196bdc8e18e9da35083c58c9770cbf6`
  - `bench/rust/bench.rs`: `e961c325b97d7fad128f832eef3f5e88b5025abe7f4e8ee3ad97240b3d26d143`
  - `rattle/bench_harness/src/main.rt`: `3834204d2c942c22e281204f8828a9aecc3f9683546cb52ef8d00baf784a9941`
  - `rattle/bench_harness/BUILD.bazel`: `0e5d6121fddfbee687ab0ebb7a441e749ea25ed1db171555ac781741741fbd7e`
  - `bench/results/2026-12-22-synthetic.json`: `c952b3b76a51c18299e4ca6b9e64ba2cff82e9f6f339e188774cd792ef0d5b9f`
  - `bench/results/2026-12-22-soak.json`: `074203531fcfc5e5a919620d5fa527ec0362c2d068fde00867713ec26e874eab`
  - `rattle/cost/src/lib.rt`: `4613983c6e1b4d2580f122324bc5d228a6b51d506d2a0fd76c87537123665de6`
  - `rattle/cost/specs/Lib.antt`: `b6166f080cbe02172aee5c04729ef10198932ff4dcb3ab21edc1849404553eb3`
  - `rattle/cost/proofs/Lib.antt`: `9d97d56ce767675bdaa6b051916f03219de191ad14565b0d9bc2338cc6b38182`
  - `rattle/cost/proofs/Replay.antt`: `884cc9e15443bd8aa7e83325fbced323a5de1d425e642d0df00b5d32bdd38d1a`
  - `rattle/cost_harness/src/main.rt`: `010d4d5606e9a3bc5eb3d7f71c777fa1f4e820ba4ceb752e48aa8ae77776c6a6`
  - `rattle/time/src/lib.rt`: `262adb3b2d1e9d91bc7cb2f206b2f8d4623dae96e18575bae1462b03678ad6de`
  - `SPEC_TIME.md`: `d200d16db6ee685a8e8b9bbb10c70a26b1b47493b55389e36a010a9338220083`
  - `visibility.mjs`: `0e294a40933cf84c9b58534f9d73e2dace132c82fe467c869254b7d3f7061f9e`
  - `visibility-checks.mjs`: `ee9229843803e951c9ea3da0f61e013e0a9b646204e9e6acaae70320e7e3f6ec`
  - `rattle/time/specs/Lib.antt`: `dcef58621538f91681fedd782ba846df059404c59c6428881e833a923702b2dc`
  - `rattle/time/proofs/Lib.antt`: `886ae641726878fde4049bcb35b53cd50b841f37baa0f6f26708e436517d1558`
  - `rattle/time/proofs/Visibility.antt`: `0c50ecbb63f7fc6815864e9858bc9b4f91a7264e9c61da9d13398d501cf4f308`
  - `rattle/time/proofs/Calendar.antt`: `af5b8bba9c7defd30785fd4e206781bc9cde0eb650c11609af47e53b61a3da24`
  - `SPEC_EXEC.md`: `685d1d0ea5690b52a68dde3c452b525bdafea588cd68856d4965807063a4b0c4`
  - `vectors-exec.json`: `c83992de3da9719fe124cd7f70c415b203ed6982cb37c0029b4ceb998e817123`
  - `exec-ledger.mjs`: `6935bcce259c45ae4faa4f41dbce8f614a7de963df132fe34d7b9edaf8eae9d0`
  - `exec-checks.mjs`: `1149265e2cfe53c13b04dbefd22bb12db9a81435ba48a90be8fe763b98047f15`
  - `compare-exec.mjs`: `a3a6be5070dfa3416bf429e797e8fba37c9af0ef214dfee9156815c54d2ff38f`
  - `test.mjs`: `4a9977cb22fa8ee7afe71fd00b1b19a46b82badfb90663a942fb62514f2820bf`
  - `rattle/exec/src/lib.rt`: `6753e663288b1355942bb7adc60c3e147634446f9453f9e3eff36035ee1527df`
  - `rattle/exec/specs/Lib.antt`: `cff30674565db9a0a2f6cc8d9408485f831c526a67e23e7889bafcff9a96e4ab`
  - `rattle/exec/proofs/Lib.antt`: `e73671540686b75ca8ec094dfef16d7f40b20633f21980d61a3bca6360456b0b`
  - `rattle/exec/proofs/Conservation.antt`: `9458081e1ffa2a871f9895992d10616d2a59b9f00bfab6725c949bcda6a7665d`
  - `rattle/exec_harness/src/main.rt`: `29f7480e90fb5817051f9dd3aa732c3bab7872aff955a4d5a49b63100b0da545`
  - `SPEC_ORDER.md`: `86723a0d22466a426f7c1055804e6d10a3ec361d2b24175b0a057529c576997b`
  - `vectors-order.json`: `74421baaee8735391ced1d5fa4692830b5a3e9cec1aa492579185a24538945cf`
  - `order-ledger.mjs`: `8d130a7a83002becea8f16d58ab4c0b7acb06a378bbb9f86fa62be660bfa1a55`
  - `order-checks.mjs`: `3370ba2c066c3a69d596b2529f601f1c6fbbf5f75af622d8939ba47bb47f4256`
  - `compare-order.mjs`: `86d2c38ccbca6bbc427fa2db2020c0202d8dc00b10a45999b773e65e7cdd82b9`
  - `rattle/order/src/lib.rt`: `c4253805004484d4c1a007f5df902231a0b65673d033b2f61b6d36987e4dbcb5`
  - `rattle/order/specs/Lib.antt`: `d5b26a5c15995ca2786e46d4e169b400cfd3fbd669ec1596e2169fa823da3dbb`
  - `rattle/order/proofs/Lib.antt`: `f8061c177fae83a22bf27a3b7b0a96212437e0ea881797d9ef917c2a51d7a7ba`
  - `rattle/order/proofs/Conservation.antt`: `6020fffe15e1c84475bf704183252144aa29dc0e74fdabb1112b9c6fa18dc08c`
  - `rattle/order/proofs/Replay.antt`: `87e16945e02534e97235504de9d22cf06b05951034166882c09eb6b4e425ef35`
  - `rattle/order_harness/src/main.rt`: `f95becfb99b6dfc56ee6fd61bf53b95b446204b58da20df9ba481a62e21e4912`
  - `SPEC_ACCOUNT.md`: `866cb15f24665f6893148de1b6d18af468c2a177951b81409630d9c206445699`
  - `account-ledger.mjs`: `6b3569cab0217f4ba5a82201485f765e905c6baf5f5ca79558c615ddee4ae127`
  - `account-checks.mjs`: `eedbee4f2d2aff100f2bde0e21aa68beb5fcddbad0b5e74c38381e6f8e410500`
  - `rattle/account/BUILD.bazel`: `3a3fac7a425817e5202fa9ea67ab8fbda803ac3a9531955e3e861626c8fc3753`
  - `rattle/account/src/lib.rt`: `0a40f73807cb441ef9351c6819e7911b7201f00c2ba98437651102ab4d33aed6`
  - `rattle/account/specs/Lib.antt`: `c3aa707581ab2d74163e2c99347b1fd8a1a73b9e4569b65e49acec160a40ed11`
  - `rattle/account/proofs/Lib.antt`: `21980f65718ff04d522dc583be699961524bf298e6538a9ef37bccabd8ec63bc`
  - `rattle/account/proofs/Amend.antt`: `679060747571a6515710930517ba89abe1a8a8ed15a4fea2c61c45ecffeb287b`
  - `rattle/account/proofs/Account.antt`: `2b401c9c532252979df6ce092afb6eae6edca602ce21c7efb214ab3f99b53fb9`

## P0a: toolchain and negative control

- Official Rattle `bank` example compiled and ran with proofs disabled on the adapted stage output; output matched `expected.txt` and comparison exited 0. Status: `passed` for the official example adapter; the adapter itself is not formally verified.
- Minimal balance contract `add_balance` in `rattle/balance/src/lib.rt` checks `checked_add` against `SomeIf result (balance + amount < 2 ^ 64) (balance + amount)`. Full proved build completed with exit 0. Status: `passed`, scope one function contract, one theorem obligation.
- Negative control: changing the postcondition value from `balance + amount` to `balance + amount + 1` made the proved build fail with exit 1, reporting the failed `returns` goal and the counterexample `balance = 0`, `amount = 0`, `result = Some 0`. Restoring the contract returned exit 0. Status: `passed` (the check rejected a false claim).
- Maintenance observations: the prover needs explicit field access before an early return to expose range facts for both reference arguments (`let last = s.last; let seq = f.seq;`); contracts must align subtraction/overflow checks with mathematical integer preconditions; AnTT specs require function-type binders (`(s : LedgerState) → ...`) rather than parenthesized parameter groups; the default `auto` tactic closed the final `step` goals with no manual lemma file. Proof maintenance cost is therefore mostly specification/contract alignment, not tactic scripting, for this small contract.

## P0b: spot ledger

- Machine-checked single-step contract in `rattle/src/lib.rt`, with mathematical model in `rattle/specs/Lib.antt`: `step` proves `SomeIf result (Accepted s.now f.now) (after s.now f.now)` under `#[total]`. Status: `passed`, scope one step transition over unsigned 64-bit inputs. This establishes exact cash/inventory updates on acceptance, nonnegative balances inherited from the model, acceptance requiring the immediate successor sequence number, and rejection whenever the mathematical transition is not accepted; on `None`, the caller keeps its original state because `step` takes `&State` and returns `Option<State>`.
- Cross-language comparison: `compare.mjs` fed 15 fixtures, 7,350 small-domain cases, and 9 boundary cases (7,374 step calls) through the compiled Rattle `step` via the unproved `ledger_harness`, and compared acceptance plus every state field with `ledger.mjs`. Result: 0 differences, `firstDiff: null`, input digest `ff35a06e459bf9701eb8a3c2525eb1ce21e07ccb2f8533ef01a1eb2d55bde3f3`. Status: `passed` for those synthetic inputs.
- The harness parses decimal fields and maps sides before calling the typed `step`; invalid sides are rejected before conversion. Parsing/serialization and the harness are outside the proof boundary. Malformed decimal strings are rejected by the wire-format decoder per `SPEC.md`, not by the typed function.
- Replay sequence properties are machine-checked for v0.2 in the P0b.3 section below; v0.1 has reference replay checks only.
- Cost basis and realized P&L v0.2: see the P0b.2 section below.

## P0b.2: cost basis and realized P&L v0.2

- Contract in [SPEC_COST.md](SPEC_COST.md): state `[last, cash, units, cost, realized]`; `cost` is unsigned 64-bit, `realized` is signed 128-bit. Buy fees enter cost basis; sell fees reduce proceeds; a partial close removes `floor(cost * qty / units)` and keeps the remainder in the open position; a full close resets `cost` to zero. Rejection preserves the whole state.
- JavaScript reference `cost-ledger.mjs` checked by `cost-checks.mjs`: 22 synthetic fixtures, replay and first-rejection checks, 34 malformed wire inputs (unsigned fields and `realized`), and 28,800 small-domain conservation cases over the acceptance and update formulas. Status: `passed` for those synthetic inputs.
- Machine-checked single-step contract in `rattle/cost/src/lib.rt`, with mathematical model in `rattle/cost/specs/Lib.antt`: `step` proves `SomeIf result (Accepted s.now f.now) (after s.now f.now)` under `#[total]`, covering acceptance bounds (including `cost + gross + fee < 2^64`, `qty <= units`, `fee <= cash + gross`, and signed 128-bit `realized` fit) and exact updates of all five fields. Full proved build of `//rattle/cost:cost_ledger` completed with exit 0. Status: `passed`, scope one step transition. The default `auto` tactic closed the goals with no manual lemma file.
- Cross-language comparison: `compare-cost.mjs` fed 22 fixtures, 13,824 small-domain cases, and 10 boundary cases (13,856 step calls) through the compiled Rattle `step` via the unproved `cost_harness`, comparing acceptance and all five state fields with `cost-ledger.mjs`. Result: 0 differences, `firstDiff: null`, input digest `2973dba5ffab75ed68da044645c43c23454dfd33429a87caa0f17653e4b8967c`. Status: `passed` for those synthetic inputs.
- As in v0.1, parsing/serialization, the harness and wire decoding are outside the proof boundary; an unknown side is rejected by the harness before conversion. A deliberate false-postcondition negative control was not rerun for v0.2 (`incomplete` for that specific check; the P0a negative control exercises the same proof pipeline).
- Replay sequence properties for v0.2 (accepted-prefix invariants and first-rejection behavior): see the P0b.3 section below.

## P0b.3: replay sequence properties

- Mathematical replay definitions in `rattle/cost/specs/Lib.antt`: `Fold`, `AllAccepted`, `Replay`, `At` and `RejectsAt`. `RejectsAt s fs k` states that the first `k` fills are accepted from `s`, the fill at index `k` belongs to `fs`, and that fill is not accepted from `Fold s (take k fs)`.
- Machine-checked theorems in `rattle/cost/proofs/Replay.antt` (14 total, checked by the `RattleTheorem` action during `bazel build //rattle/cost:cost_ledger`, exit 0):
  - `fold_append`: folding a concatenation equals folding the parts in sequence.
  - `accepted_append`, `accepted_concat`, `accepted_take`: acceptance decomposes and recomposes across concatenation and prefix truncation.
  - `at_length`, `at_take`, `at_append`: an indexed fill lies in range and is preserved by taking or appending.
  - `take_append_le`: taking at most the prefix length is unchanged by appending a suffix.
  - `all_accepted_at`: every accepted fill in the sequence is accepted at the state reached by the preceding prefix.
  - `all_accepted_sequence`: after an accepted sequence, `last` equals the initial `last` plus the number of fills.
  - `rejects_unique`: an index satisfying `RejectsAt` is unique.
  - `rejects_not_all`: a rejection exists only when the whole sequence is not fully accepted.
  - `rejects_append`: the first-rejection index is unchanged when a suffix is appended.
  - `first_reject_state`: the state before the first rejection is exactly `Fold s (take k fs)`, with the `k`-th fill rejected there.
- Status: `passed` for the stated mathematical model over `List LedgerFill`. The theorems do not cover wire decoding, the harness, or that a compiled loop executes one call per fill; those remain outside the machine-checked boundary.

## P0b.4: frozen replay adapter comparison

- Public generic whole-batch runner `compare-batch.mjs`: reads a local normalized batch file with a manifest (`caseCount`, `eventCount`, `eventDigest`), validates the canonical event stream against the reference, sends the whole batch in one call to the isolated `cost_harness` process, checks the manifest and output line count, and reports per-event differences plus a completeness manifest. Remote URLs are rejected, and the CLI requires an explicit manual `--offline` trigger.
- Synthetic fixture `batch-synthetic.json` has 2 cases / 5 events (accepted cost round trip and two rejections). `batch-checks.mjs` runs 33 checks: zero differences on the valid batch, missing file, truncated JSON, manifest count mismatch, digest mismatch, truncated harness output, wrong result line, non-zero harness exit, missing executable, signal crash, simulated and real process timeout, invalid timeout argument, malformed event, remote path rejection, CLI manual-trigger requirement and CLI failure/timeout exit codes. Missing or truncated input never reports `complete: true` or passes. Status: `passed` for the public generic runner and synthetic fixture.
- Controlled downstream read-only adapter check (kept outside this repository): on a synthetic local backtest result with 2 accepted fills, an offline exporter produced one normalized batch with manifest `caseCount: 1`, `eventCount: 2`, `eventDigest: 5ef68fd47b3fb759b52dad6b4966b09be45e86ad9e8419f5d5ca8650bff720de` and fed the whole batch to `compare-batch.mjs --offline` against the isolated Rattle `cost_harness`. Result: `complete: true`, `inputComplete: true`, `outputComplete: true`, `differenceCount: 0`, harness exit 0. Missing, compacted, truncated, empty and non-exact-quantized inputs are rejected as incomplete; remote paths and calls without `--offline` are rejected. 7 synthetic adapter unit tests passed. Status: `passed` for the controlled synthetic adapter check; private production batches, adapter implementation and internal logs remain outside this repository. The harness and wire parsing remain outside the machine-checked proof boundary.

## P0c: time visibility

- `visibility.mjs` implements the UTC open-time boundary, fixed-period close cutoff, actual `availableAt` check, gap handling, weekly schedule, explicit session calendars, duplicate/out-of-order normalization and multi-period subscription snapshots. `visibility-checks.mjs` runs 43 synthetic cases covering `1m`, `1h`, `4h`, `1d`, equality at close and availability, cross-day/cross-year, gaps without backfill, weekly bars and weekly driving schedule, delayed availability, sessions (start/end equality, crossing session ends, overnight exclusion, multiple sessions), duplicate opens and revisions, out-of-order catalogs, multi-period snapshots and cross-period ordering, malformed inputs, and future-bar injection with a leak detector. Status: `passed` for those synthetic cases.
- Selector-level property only: `cutoff`/visibility tests cannot establish that an arbitrary strategy never bypasses the data entry point. Sessions are caller-supplied integer intervals, not an exchange calendar service; revised bars are normalized on the visible set, and external publication schedules are not modeled beyond the explicit `availableAt` field. The selector-level Rattle contracts and AnTT theorems are in the P0c.2 section below.

## P0c.2: time visibility proof and private alignment

- Rattle implementation in `rattle/time/src/lib.rt`, mathematical model in `rattle/time/specs/Lib.antt`: `boundary` proves the conditional decision boundary and `is_visible` proves `(result ≡ true) ↔ Visible bar boundary period` under the timestamp/period fit preconditions. Full proved build of `//rattle/time:time_visibility` completed with exit 0.
- Machine-checked selector theorems in `rattle/time/proofs/Visibility.antt` (16 total):
  - `visible_closed`, `visible_available`: visibility implies both the close and actual-availability bounds.
  - `visible_monotone`: visibility is monotone in the decision boundary.
  - `equality_visible`: equality at both close and availability counts as visible.
  - `visible_implies_cutoff`, `cutoff_implies_visible`: for `P ≤ B`, visibility is equivalent to `open ≤ B - P` and `available ≤ B`.
  - `all_visible_at`, `selected_visible`: every listed visible bar is visible and a selected bar is visible.
  - `selected_latest`, `selected_unique_open`: a selected bar has the latest open among visible bars; any two selections have the same open time.
  - `select_latest_prepend`, `nonvisible_ignored`, `no_visible_not_selects`, `no_visible_prepend`: prepending a non-visible bar does not change a valid selection, and a list with no visible bar has no selection.
  - `boundary_no_current`, `boundary_include_current`: the boundary is `clock` when the current period is excluded and `clock + drive` when included.
- Machine-checked calendar and selection-composition theorems in `rattle/time/proofs/Calendar.antt` (24 total, checked by the same `RattleTheorem` action):
  - `fits_session_start`, `fits_session_end`: a bar fitting a session starts at or after the session start and closes at or before the session end.
  - `calendar_visible_projects`, `calendar_visible_fits`, `calendar_visible_monotone`: calendar-visible bars project to visibility and session fit, and remain visible under a later decision boundary.
  - `fits_calendar_shift`, `no_sessions_no_fits`, `no_sessions_no_calendar_visible`: shifting a bar by a fitting period preserves calendar fit; no sessions means neither fit nor calendar visibility.
  - `calendar_visible_prepend_session`, `select_on_latest_prepend`, `select_on_nonvisible_ignored`, `no_calendar_visible_not_selects`: prepending sessions or non-visible bars does not change a valid selection, and a list with no calendar-visible bar has no selection.
  - `selected_on_visible`, `selected_on_fits`, `selected_on_latest`: a selected bar is calendar-visible, fits its session and has the latest open among calendar-visible bars.
  - `visible_long_implies_short`, `selected_period_visible_shorter`, `selected_period_monotone_open`: a longer-period visible bar is visible at any shorter period, and the selected open for a longer period never exceeds the selected open for a shorter period when both exist.
  - `select_latest_insert_older_prepend`, `select_latest_insert_visible_older`, `select_latest_insert_newer_prepend`, `select_latest_insert_visible_newer`: insertion properties for older, newer, duplicate and non-visible bars.
  - `selected_unique_open`, `selected_open_preserved_by_visible_older`: any two selections share the open time; prepending an older visible bar preserves the selected open.
- Controlled downstream trace-alignment check (kept outside this repository): on a synthetic 2-decision trace with a synthetic UTC bar catalog, an offline aligner validated schema `decision-trace-v1`, reported totals (`entryCount: 2`, `totalDecisions: 2`, `truncated: false`, limit 2000), observed counts (`order: 1`, `no_order: 1`), contiguous sequence numbers, timestamp/current-time equality and cutoff checks (2 checks, 0 future leaks), plus catalog alignment (2 checks, 0 mismatches). Result: `passed`. Missing, unavailable, non-contiguous, over-limit or truncated traces are reported `incomplete` or `failed` and never pass; 11 synthetic adapter unit tests passed. Status: `passed` for the controlled synthetic alignment; private production traces, adapter implementation and internal logs remain outside this repository. End-to-end non-leakage still depends on withholding future data or mediating the data entry point.

## P1: execution accounting v0.1

- Contract in [SPEC_EXEC.md](SPEC_EXEC.md): state `[orderQty, side, referencePrice, filledQty, gross, fees, referenceNotional]`; fill `[qty, gross, fee]`. All numeric fields are unsigned 64-bit and `side` is `BUY` or `SELL`. Acceptance requires positive `qty` and fill `gross`, no overfill (`filledQty <= orderQty` and `filledQty + qty <= orderQty`), and 64-bit fit of cumulative `gross`, `fees`, per-fill reference value and cumulative `referenceNotional`. Rejection preserves the whole state.
- JavaScript reference `exec-ledger.mjs` checked by `exec-checks.mjs`: 17 synthetic fixtures, replay and first-rejection checks, 72 malformed wire inputs, and 13,824 small-domain cases over the acceptance and update formulas, including remaining-quantity conservation and slippage sign for both sides. Status: `passed` for those synthetic inputs.
- Machine-checked single-step contract in `rattle/exec/src/lib.rt`, with mathematical model in `rattle/exec/specs/Lib.antt`: `step` proves `SomeIf result (accepted s.now f.now) (after s.now f.now)` under `#[total]`, covering acceptance bounds and exact updates of all seven fields. Full proved build of `//rattle/exec:exec_ledger` completed with exit 0. Status: `passed`, scope one step transition. The default `auto` tactic closed the goals with no manual lemma file.
- Machine-checked conservation theorems in `rattle/exec/proofs/Conservation.antt` (3 total): `accepted_remaining` (remaining quantity decreases by exactly the fill quantity), `filled_conserves_order` (filled plus remaining equals order quantity after acceptance), and `reference_notional_after` (exact reference-notional update). Status: `passed` for those three properties.
- Cross-language comparison: `compare-exec.mjs` fed 17 fixtures and 13,824 small-domain cases (13,841 step calls) through the compiled Rattle `step` via the unproved `exec_harness`, comparing acceptance and all seven state fields with `exec-ledger.mjs`. Result: 0 differences, `firstDiff: null`, input digest `e88f8062cc389a07d2d581263211e52eda8f30a150c92c2561940d0f7d1fd724`. Status: `passed` for those synthetic inputs.
- As in earlier ledgers, parsing/serialization, the harness and wire decoding are outside the proof boundary; an unknown side is rejected by the harness before conversion. The AnTT model defines slippage and the reference model computes it, but no AnTT theorem about slippage is claimed yet. Limit prices, partial fills and cancellations are specified in the order lifecycle section below; amendments, multi-order books, aggregate account risk and settlement totals are modeled in the P2.2 account section below.

## P1: offline order lifecycle v0.1

- Contract in [SPEC_ORDER.md](SPEC_ORDER.md): state `[orderQty, side, limitPrice, referencePrice, filledQty, gross, fees, referenceNotional, maxNotional, cancelled]`; fill `[qty, gross, fee]`. Acceptance requires an uncancelled order, positive `qty` and fill `gross`, no overfill (partial fills allowed), buy `gross <= limitPrice * qty` or sell `gross >= limitPrice * qty`, cumulative gross `<= maxNotional`, and 64-bit fit of all intermediate and cumulative values. Cancellation requires an uncancelled order with `filledQty < orderQty` and sets `cancelled` to `true`; otherwise it is rejected with the state unchanged.
- JavaScript reference `order-ledger.mjs` checked by `order-checks.mjs`: 21 fill fixtures, 7 cancellation fixtures, replay/first-rejection checks, 95 malformed wire inputs, 62,208 fill small-domain cases and 36 cancellation domain cases. Status: `passed` for those synthetic inputs.
- Machine-checked contracts in `rattle/order/src/lib.rt`, with mathematical model in `rattle/order/specs/Lib.antt`: `step` proves `SomeIf result (Accepted s.now f.now) (after s.now f.now)` and `cancel` proves `SomeIf result (CancelAccepted s.now) (cancelAfter s.now)` under `#[total]`. Full proved build of `//rattle/order:order_ledger` completed with exit 0. Status: `passed`, scope one-step fill and cancellation transitions.
- Machine-checked theorems in `rattle/order/proofs/Conservation.antt` (6 total): `accepted_remaining`, `filled_conserves_order`, `risk_limit_after`, `reference_notional_after`, `cancel_closes_remaining` and `cancel_preserves_fills`. Status: `passed` for those six properties.
- Machine-checked replay sequence theorems in `rattle/order/proofs/Replay.antt` (16 total, checked by the same `RattleTheorem` action): `fold_append`, `accepted_append`, `accepted_concat`, `accepted_take`, `at_length`, `at_take`, `at_append`, `all_accepted_at`, `all_accepted_filled_le`, `all_accepted_risk`, `all_accepted_gross_monotone`, `rejects_unique`, `rejects_not_all`, `take_append_le`, `rejects_append` and `first_reject_state`. These cover accepted-prefix decomposition, index lookup, cumulative filled/risk/monotonicity invariants for partial fills, uniqueness and suffix stability of the first rejection, and the exact pre-rejection state. Status: `passed` for the mathematical fill replay model.
- Cross-language comparison: `compare-order.mjs` fed 21 fill fixtures, 7 cancellation fixtures, 62,208 fill small-domain cases and 36 cancellation domain cases (62,272 comparisons) through the compiled Rattle `step` and `cancel` via the unproved `order_harness`, comparing acceptance and all ten state fields with `order-ledger.mjs`. Result: 0 differences, `firstDiff: null`, input digest `891bbf07d27385da2f43befb5f9902bcce3c90a2f389d6d12f66b00b6022341e`. Status: `passed` for those synthetic inputs.
- As in earlier crates, parsing/serialization, the harness and wire decoding are outside the proof boundary; an unknown side is rejected by the harness before conversion. Slippage is defined in the model and checked by the reference but has no dedicated AnTT theorem here. `maxNotional` is a per-order gross notional cap only; amendments, multiple orders, account-wide gross cap, non-interference and settlement snapshot totals are covered in the P2.2 section below.

## P2.1: cross-module composition

- Contract in [SPEC_COMPOSE.md](SPEC_COMPOSE.md): `toExecState` and `toExecFill` project an offline order fill and state into execution accounting; `CombinedState` pairs an order state with a cost ledger state; `toLedgerFill` derives the next ledger fill with `seq = ledger.last + 1` and the order side; `CombinedAccepted` requires both component acceptances; `combinedAfter`, `CombinedFold`, `CombinedAllAccepted` and `ledgerFills` lift the transition and replay.
- Machine-checked theorems in `rattle/compose/proofs/Refinement.antt` (19 total, checked by the `RattleTheorem` action during `bazel build //rattle/compose:composition`, exit 0):
  - Order-to-execution refinement: `order_accepted_refines_exec`, `order_after_refines_exec_after`, `order_fold_refines_exec_fold`, `order_replay_refines_exec`.
  - Combined projections: `combined_accepted_projects_order`, `combined_accepted_projects_ledger`, `combined_accepted_refines_exec`, `combined_all_accepted_projects_order`, `combined_all_accepted_projects_ledger`, `combined_fold_projects_order`, `combined_fold_projects_ledger`, `combined_replay_refines_exec`.
  - Combined replay accounting: `combined_fill_sequence`, `combined_ledger_last` (final `last` is initial `last` plus the number of fills), `combined_order_filled` (final `filled_qty` is initial plus total fill quantity), `combined_replay_remaining` (filled plus remaining equals `order_qty` from a valid baseline), and `combined_replay_risk` (cumulative gross stays within `max_notional`).
  - Cancellation: `combined_cancel_preserves_ledger` and `combined_cancel_closes_order`.
- Status: `passed` for the mathematical composition model. The scope is one offline order and one spot ledger; wire decoding, harnesses, matching, amendments, multiple orders, account-level risk and settlement remain outside this proof boundary.

## P2.2: order amendments and multi-order account model

- Contract in [SPEC_ACCOUNT.md](SPEC_ACCOUNT.md): cancel-replace amendment `[newQty, newLimitPrice, newReferencePrice, newMaxNotional]`; `AccountState` with `orders : List OrderState` and `max_account_gross`; accepted account fills require the indexed order, single-order fill acceptance and `totalGross orders + fill.gross <= max_account_gross`; indexed amendments and cancellations preserve other orders; `Settlement` is a read-only snapshot of total filled quantity, gross, fees and reference notional.
- JavaScript reference `account-ledger.mjs` checked by `account-checks.mjs`: 8 amendment fixtures, 432 amendment small-domain cases, 36 account cap/other-order cases, aggregate settlement, replay rejection, malformed inputs and action tuples. Status: `passed` for those synthetic inputs.
- Proof-only crate `rattle/account/` with proof target `//rattle/account:account_ledger` (AnTT only; no compiled Rattle runtime or harness). The mathematical model is in `rattle/account/specs/Lib.antt`; full proved build completed with exit 0 and 48 theorem declarations checked:
  - `rattle/account/proofs/Amend.antt` (16 total): `amend_preserves_filled`, `amend_preserves_gross`, `amend_preserves_fees`, `amend_preserves_reference_notional`, `amend_preserves_cancelled`, `amend_preserves_buy`, `amend_sets_order_qty`, `amend_sets_limit_price`, `amend_sets_reference_price`, `amend_sets_max_notional`, `amend_remaining`, `amend_remaining_positive`, `amend_open_remaining`, `amend_risk_limit_after`, `amend_requires_uncancelled` and `amend_requires_positive_open`.
  - `rattle/account/proofs/Account.antt` (32 total): `order_after_gross`, `order_after_fees`, `order_after_filled`, `order_after_reference_notional`, `amend_after_gross`, `amend_after_fees`, `amend_after_filled`, `amend_after_reference_notional`, `cancel_after_gross`, `total_gross_replace_at`, `total_fees_replace_at`, `total_filled_replace_at`, `total_reference_replace_at`, `replace_at_other`, `account_total_gross_after`, `account_total_fees_after`, `account_total_filled_after`, `account_total_reference_after`, `account_risk_limit_after`, `account_fill_preserves_cap`, `account_other_order_unchanged`, `account_amend_total_gross`, `account_amend_total_fees`, `account_amend_total_filled`, `account_amend_total_reference`, `account_cancel_total_gross`, `account_cancel_closes_order`, `settle_gross_after`, `settle_fees_after`, `settle_filled_after`, `settle_reference_notional_after` and `settle_gross_preserved_by_amend`.
- Status: `passed` for the mathematical account model. The account cap is a gross-notional cap over order `gross` fields only; fees and reference notional are tracked separately. Quote-currency/position-level risk, buying power, multiple accounts, order matching/routing, exchange acknowledgements, historical fill revisions, cash/inventory posting and tax/clearing remain outside the proof boundary. Wire decoding, the JavaScript reference and action-tuple parsing are not machine-checked.

## P1.1: synthetic benchmark, long replay stability and fault injection

- Public benchmark protocol and detailed tables are in [bench/README.md](bench/README.md); the full recorded environment, input digests, protocol, latencies, throughput, CPU seconds, peak RSS, failure counts and raw samples are in [bench/results/2026-12-22-synthetic.json](bench/results/2026-12-22-synthetic.json). All workloads are deterministic synthetic inputs; no real market data or private implementation is involved.
- Recorded host and build modes: x86_64 Linux `7.0.0-48-generic`, AMD Ryzen 7 7730U with Radeon Graphics (16 logical CPUs), 26.8 GiB RAM, Node `v24.21.0`, Python `3.14.4`, `rustc 1.99.0-nightly (d453bdd8f 2026-08-14)`, Bazel `9.3.1`, Rattle revision `3237c1496bb7566637d2bacf51c67d8c984d4e56`. Four single-threaded implementations (Python baseline, optimized Python, Rust `-O`, unproved Rattle harness over the proved cost ledger and time visibility functions built with `proved=False, o3=True, whole_program=True`) ran sequentially on the same generated files; every output line was verified against the JavaScript oracle. Workloads: `fills_1m` (1,000,000 fill steps), `bars_4h_3y` (6,570 bars), `bars_1m_3y` (1,578,000 bars), `params_1k` (1,000 parameter sets x 1,000 fills = 1,000,000 fill steps). Protocol: 1 verified warmup + 20 measured repeats per implementation/workload/phase; nearest-rank percentiles; warmups counted as attempts but excluded from percentiles; kernel primary latency is an in-process monotonic timer around the hot loop with parsing before the timer; end-to-end primary latency is external wall time from spawn through exit including stdin parsing and result output; CPU seconds and peak memory come from GNU `/usr/bin/time -v`.
- Result: `passed`, 672 attempts, 0 failures, failure rate 0. P50 latencies in milliseconds (kernel / end-to-end):

| Workload | Python baseline | Optimized Python | Rust | Rattle |
| --- | ---: | ---: | ---: | ---: |
| `fills_1m` | 356.723 / 728.695 | 112.429 / 439.796 | 3.030 / 72.067 | 2.716 / 58.039 |
| `bars_4h_3y` | 0.509 / 18.085 | 0.403 / 17.480 | 0.003 / 4.118 | 0.004 / 3.518 |
| `bars_1m_3y` | 129.341 / 568.412 | 100.817 / 471.682 | 1.312 / 107.282 | 1.135 / 72.659 |
| `params_1k` | 380.009 / 400.603 | 115.361 / 133.813 | 2.791 / 6.654 | 2.755 / 6.063 |

- Measured P50 ratios: Rattle vs optimized Python was 41.398x / 90.991x / 88.802x / 41.866x in the kernel phase and 7.578x / 4.969x / 6.492x / 22.072x in the end-to-end phase for `fills_1m` / `bars_4h_3y` / `bars_1m_3y` / `params_1k`. P95/P99, throughput, CPU seconds, peak RSS and all raw samples are in the result JSON; figures are specific to this host, build modes, synthetic data, thread count and sequential run order, not general throughput claims. The benchmark harness and wire I/O are outside the proof boundary. Status: `passed` for the recorded synthetic single-host run.
- Long replay stability via `stability-checks.mjs`: 1,000,000 accepted cost fills streamed through the compiled Rattle `cost_harness`, repeated 3 times. Input digest `b6bc323e79181d3425c0eb6b7c5057f6da4bf102e547687312c8a2014f841a16`; expected result digest `eb1e3255bc79b6c1dc71bb4d18be76b9354230708ecc4de0aa306d1818467875` matched all 3 runs, with identical repeated digests; final state `1000000 1000000024000000 0 0 24000000`; 0 failures. Status: `passed` for the synthetic replay.
- Longer synthetic soak via `soak-checks.mjs` ([result JSON](bench/results/2026-12-22-soak.json)): 5,000,000 accepted cost fills generated and streamed through temporary files into the compiled Rattle `cost_harness`, repeated 3 times on the recorded single host with GNU `/usr/bin/time` resource metrics per run. Input digest `95b80bfbf86d2fe757337aac10ae8c206dad8764aff2bc1a961f16760732095e`; expected and all 3 run result digests `10e83382a8169df973d7e59044ec218c51bc2f9d394abb438550ed6969fbecc0`; final state `5000000 1000000120000000 0 0 120000000`; 3 attempts, 0 failures, failure rate 0. Wall time P50 6,015.38 ms (min 6,006.29, max 6,041.08), CPU seconds P50 6.00 (min 5.99, max 6.02), peak RSS 401,408 bytes on all 3 runs within the 134,217,728-byte sanity bound (`boundedMemory: true`), throughput P50 831,202 fills/wall-second and 833,333 fills/CPU-second; 8 checks. Status: `passed` for the recorded synthetic single-host soak; resource figures are host-specific and the harness and I/O remain outside the proof boundary.
- Fault injection via `stability-checks.mjs`: 10-event whole batch covering `sequence-gap`, `invalid-side`, `zero-qty`, `zero-gross`, `insufficient-cash`, `oversell`, `cost-overflow`, `units-overflow`, `realized-overflow` and `sell-cash-overflow`. The normal batch matched reference reject lines through the Rattle harness with `differenceCount: 0` and harness exit 0; a synthetic corrupted output turning every `reject` line into `ok` was detected as not passed with 10 differences. 5 checks passed. Status: `passed` for those synthetic fault cases.

## Not covered

- Clean-environment reproduction: a fresh local clone with a fresh Bazel output root on the original host completed the full proved build (`//rattle:spot_ledger`, `//rattle/harness:ledger_harness`, `//rattle/cost:cost_ledger`, `//rattle/cost_harness:cost_harness`, `//rattle/time:time_visibility`, `//rattle/exec:exec_ledger`, `//rattle/exec_harness:exec_harness`, `//rattle/order:order_ledger`, `//rattle/order_harness:order_harness`) in 362.5 s (134 actions) with all Node checks, 7,374 + 13,856 + 13,841 + 62,272 cross-language comparisons and the 23 batch checks then present passing. A second, independent x86_64 Linux host (Ubuntu 26.04.1, AMD Ryzen 5 7640HS, 12 threads, 18 GiB RAM, Node v24.21.0, Bazel 9.3.1, matching compiler SHA256) built the same nine targets at commit `30c7c32` from a fresh clone and fresh Bazel output root in 359 s wall (first proved target 346.7 s; remaining eight targets at most 3.1 s each) and passed all Node checks with zero differences, `firstDiff: null`, and matching input digests (`ff35a06e…`, `2973dba5…`, `e88f8062…`, `891bbf07…`). Status: `passed` on two x86_64 Linux hosts. The later cross-module composition target `//rattle/compose:composition`, proof-only account target `//rattle/account:account_ledger` and expanded time visibility target `//rattle/time:time_visibility` were built and their 19 + 48 + 40 theorems checked on the original host; they were not part of the earlier two-host clean reproduction. The expanded 33-check batch suite, 43-case visibility suite, synthetic benchmark and stability/fault checks were run on the original host and recorded above; the benchmark harness target is unproved and not part of the proved-target clean build.
- Private production batches and decision traces: not committed; controlled synthetic adapter results are reported under P0b.4 and P0c.2, and adapter implementations, internal logs and real data stay outside this repository.
- Synthetic same-host benchmark: `passed` only for the recorded 2026-12-22 single-host, single-thread synthetic run in `bench/results/2026-12-22-synthetic.json`. Generalization to other hardware, build modes, real market data, network I/O, multi-threading or production workloads is `unsupported`; no unmeasured figures are claimed.
- Real market data, live trading, order matching, fees quoted by an exchange, or strategy profitability: out of scope.
- Adapter correctness, wire decoding, and the upstream Rattle compiler trust boundary: outside the machine-checked theorem.

## Reproduction

```sh
node test.mjs
node example.mjs
node visibility-checks.mjs

# With Rattle checked out at the pinned revision and Bazel 9.3.1 available:
export RATTLE=/path/to/anthropics-rattle
bazel build //rattle:spot_ledger --override_module=rattle="$RATTLE"
bazel build //rattle/harness:ledger_harness --override_module=rattle="$RATTLE"
node compare.mjs
bazel build //rattle/cost:cost_ledger --override_module=rattle="$RATTLE"
bazel build //rattle/cost_harness:cost_harness --override_module=rattle="$RATTLE"
node compare-cost.mjs
node batch-checks.mjs
bazel build //rattle/time:time_visibility --override_module=rattle="$RATTLE"
bazel build //rattle/exec:exec_ledger --override_module=rattle="$RATTLE"
bazel build //rattle/exec_harness:exec_harness --override_module=rattle="$RATTLE"
node compare-exec.mjs
bazel build //rattle/order:order_ledger --override_module=rattle="$RATTLE"
bazel build //rattle/order_harness:order_harness --override_module=rattle="$RATTLE"
node compare-order.mjs
bazel build //rattle/compose:composition --override_module=rattle="$RATTLE"
bazel build //rattle/account:account_ledger --override_module=rattle="$RATTLE"
node stability-checks.mjs
node soak-checks.mjs --fills 5000000 --repeats 3 --out bench/results/2026-12-22-soak.json

# Synthetic benchmark (requires GNU /usr/bin/time, Python 3 and rustc):
bazel build //rattle/bench_harness:bench_harness --override_module=rattle="$RATTLE"
mkdir -p bench-out/bin
rustc -O -C debuginfo=0 bench/rust/bench.rs -o bench-out/bin/rust_bench
node bench/run-benchmarks.mjs --repeats 20 --warmups 1 --out bench/results/2026-12-22-synthetic.json
```
