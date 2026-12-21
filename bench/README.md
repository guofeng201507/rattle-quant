# Synthetic performance benchmarks and stability checks

This directory contains deterministic, synthetic-only benchmarks comparing four single-threaded implementations of the public cost ledger and time visibility rules:

- `python_baseline`: validated reference port in `bench/python/baseline.py`, run with `python3`.
- `python_optimized`: optimized Python variant in `bench/python/optimized.py` with inlined loops and byte parsing for the canonical input format, run with `python3`.
- `rust`: `bench/rust/bench.rs`, compiled with `rustc -O -C debuginfo=0`.
- `rattle`: `rattle/bench_harness/src/main.rt`, an unproved harness calling the proved `cost_ledger` and `time_visibility` functions, built as `rattle_binary(proved=False, o3=True, whole_program=True)`.

All four implementations read the same canonical input from stdin, print one canonical result line to stdout and `compute_ns=<n>` to stderr. The orchestrator verifies every result line against the JavaScript reference oracle in `bench/workloads.mjs` (which uses `cost-ledger.mjs` and `visibility.mjs`).

No real market data, exchange data, credentials or private implementations are used. All figures are specific to the recorded host, build modes, synthetic inputs, single thread and sequential run order. Do not cite these numbers as general throughput claims.

## Workloads

| Workload | Operations | Input bytes | Description |
| --- | ---: | ---: | --- |
| `fills_1m` | 1,000,000 fill steps | 20,388,896 | Repeating synthetic buy/sell fill sequence replayed through the cost ledger |
| `bars_4h_3y` | 6,570 bar visibility checks | 144,540 | Three years of synthetic 4-hour bars with `open` / `available` timestamps and the fixed UTC boundary |
| `bars_1m_3y` | 1,576,800 bar visibility checks | 34,689,600 | Three years of synthetic 1-minute bars with `open` / `available` timestamps and the fixed UTC boundary |
| `params_1k` | 1,000,000 fill steps | 27,890 | 1,000 synthetic parameter sets, each replaying 1,000 fills and accumulating a checksum |

Input files are generated locally under the ignored `bench-out/inputs/` directory. Their byte sizes and SHA256 digests are recorded in each result JSON; `--regen` regenerates them.

## Measurement protocol

Runs are sequential, single-threaded and use `LC_ALL=C`, `OMP_NUM_THREADS=1`, `RAYON_NUM_THREADS=1`. Each implementation/workload/phase executes one warmup plus 20 measured repeats by default. Every warmup and measured run is verified against the oracle; warmups count as attempts and failures but are excluded from latency percentiles.

- `kernel` primary latency is an in-process monotonic timer around the hot ledger/visibility loop only. Input parsing happens before the timer starts. External wall time, CPU seconds and peak RSS are still recorded for the whole invocation.
- `e2e` primary latency is external wall time from spawning the process through exit, including reading canonical stdin from a file, parsing input and writing the result line. Internal `compute_ns`, CPU seconds and peak RSS are also recorded.
- Percentiles use nearest rank: sorted sample index `ceil(p/100 * n)`, 1-based.
- Throughput is `operations / primary P50 latency in seconds`.
- CPU seconds are GNU `/usr/bin/time -v` user plus system seconds for the whole invocation.
- Peak memory is GNU `/usr/bin/time -v` maximum resident set size for the whole invocation.
- Failure rate is `failures / (warmups + measured repeats)`. A timeout, signal, non-zero exit, unexpected stdout or result mismatch is a failure. A missing executable marks that implementation `incomplete`; no numbers are fabricated.

## Recorded result

Full protocol, environment, input digests, percentiles, CPU seconds, peak RSS and raw samples are in [results/2026-12-22-synthetic.json](results/2026-12-22-synthetic.json). Recorded environment: `x86_64` Linux `7.0.0-48-generic`, AMD Ryzen 7 7730U with Radeon Graphics (16 logical CPUs), 26.8 GiB RAM, Node `v24.21.0`, Python `3.14.4`, `rustc 1.99.0-nightly (d453bdd8f 2026-08-14)`, Bazel `9.3.1`, Rattle revision `3237c1496bb7566637d2bacf51c67d8c984d4e56`.

Overall: `passed`, 672 attempts, 0 failures, failure rate 0. Rattle vs optimized Python P50 ratios were 41.398x / 90.991x / 88.802x / 41.866x for the kernel phase and 7.578x / 4.969x / 6.492x / 22.072x for the end-to-end phase on `fills_1m` / `bars_4h_3y` / `bars_1m_3y` / `params_1k`.

### Kernel phase (primary = in-process monotonic timer)

| Workload | Impl | P50 ms | P95 ms | P99 ms | Throughput (ops/s) | CPU s (P50) | Peak RSS MiB (P50) | Failures |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| fills_1m | python_baseline | 356.723 | 393.695 | 478.181 | 2803296 | 0.84 | 216.81 | 0/21 |
| bars_4h_3y | python_baseline | 0.509 | 0.555 | 0.601 | 12911264 | 0.01 | 10.79 | 0/21 |
| bars_1m_3y | python_baseline | 129.341 | 147.564 | 158.884 | 12191066 | 0.70 | 215.27 | 0/21 |
| params_1k | python_baseline | 380.009 | 394.645 | 398.992 | 2631518 | 0.39 | 10.32 | 0/21 |
| fills_1m | python_optimized | 112.429 | 123.101 | 124.121 | 8894512 | 0.51 | 171.04 | 0/21 |
| bars_4h_3y | python_optimized | 0.403 | 0.429 | 0.430 | 16306533 | 0.01 | 10.98 | 0/21 |
| bars_1m_3y | python_optimized | 100.817 | 112.618 | 113.608 | 15640174 | 0.54 | 215.43 | 0/21 |
| params_1k | python_optimized | 115.361 | 127.851 | 128.384 | 8668475 | 0.12 | 10.37 | 0/21 |
| fills_1m | rust | 3.030 | 3.088 | 3.090 | 329987698 | 0.08 | 40.27 | 0/21 |
| bars_4h_3y | rust | 0.003 | 0.005 | 0.005 | 1900491756 | 0.00 | 2.39 | 0/21 |
| bars_1m_3y | rust | 1.312 | 1.349 | 1.352 | 1201933705 | 0.11 | 26.19 | 0/21 |
| params_1k | rust | 2.791 | 2.933 | 2.966 | 358303633 | 0.00 | 2.27 | 0/21 |
| fills_1m | rattle | 2.716 | 2.738 | 2.760 | 368210611 | 0.06 | 32.50 | 0/21 |
| bars_4h_3y | rattle | 0.004 | 0.005 | 0.005 | 1483739837 | 0.00 | 0.38 | 0/21 |
| bars_1m_3y | rattle | 1.135 | 1.243 | 1.249 | 1388871762 | 0.07 | 24.63 | 0/21 |
| params_1k | rattle | 2.755 | 2.907 | 3.040 | 362912913 | 0.00 | 0.38 | 0/21 |

### End-to-end phase (primary = external wall time)

| Workload | Impl | P50 ms | P95 ms | P99 ms | Throughput (ops/s) | CPU s (P50) | Peak RSS MiB (P50) | Failures |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| fills_1m | python_baseline | 728.695 | 738.019 | 739.048 | 1372317 | 0.71 | 10.17 | 0/21 |
| bars_4h_3y | python_baseline | 18.085 | 18.959 | 19.335 | 363283 | 0.01 | 10.03 | 0/21 |
| bars_1m_3y | python_baseline | 568.412 | 584.131 | 588.406 | 2774047 | 0.55 | 10.17 | 0/21 |
| params_1k | python_baseline | 400.603 | 408.854 | 418.776 | 2496235 | 0.39 | 10.17 | 0/21 |
| fills_1m | python_optimized | 439.796 | 447.755 | 449.359 | 2273781 | 0.42 | 98.29 | 0/21 |
| bars_4h_3y | python_optimized | 17.480 | 18.467 | 18.767 | 375858 | 0.01 | 10.62 | 0/21 |
| bars_1m_3y | python_optimized | 471.682 | 488.831 | 491.987 | 3342927 | 0.46 | 151.55 | 0/21 |
| params_1k | python_optimized | 133.813 | 136.410 | 136.890 | 7473138 | 0.12 | 10.20 | 0/21 |
| fills_1m | rust | 72.067 | 75.665 | 76.549 | 13875920 | 0.06 | 2.27 | 0/21 |
| bars_4h_3y | rust | 4.118 | 4.324 | 4.344 | 1595607 | 0.00 | 2.27 | 0/21 |
| bars_1m_3y | rust | 107.282 | 111.844 | 113.409 | 14697736 | 0.09 | 2.27 | 0/21 |
| params_1k | rust | 6.654 | 7.118 | 7.181 | 150294148 | 0.00 | 2.27 | 0/21 |
| fills_1m | rattle | 58.039 | 58.788 | 59.010 | 17229885 | 0.05 | 0.38 | 0/21 |
| bars_4h_3y | rattle | 3.518 | 3.627 | 3.634 | 1867606 | 0.00 | 0.38 | 0/21 |
| bars_1m_3y | rattle | 72.659 | 73.198 | 73.456 | 21701379 | 0.06 | 0.38 | 0/21 |
| params_1k | rattle | 6.063 | 6.243 | 6.265 | 164945597 | 0.00 | 0.38 | 0/21 |

These figures include only synthetic inputs and a single desktop-class host. They do not measure real-market data, network I/O, multi-threading or production strategy profitability. The Rattle benchmark harness and all wire parsing/serialization are outside the machine-checked proof boundary.

## Reproduction

From the public repository root, with Node.js 20+, Python 3, a Rust nightly compiler, Bazel 9.3.1, GNU `/usr/bin/time` and a Rattle checkout at the pinned revision:

```sh
mkdir -p bench-out/bin
rustc -O -C debuginfo=0 bench/rust/bench.rs -o bench-out/bin/rust_bench
export RATTLE=/absolute/path/to/rattle
bazel build //rattle/bench_harness:bench_harness --override_module=rattle="$RATTLE"
node bench/run-benchmarks.mjs --repeats 20 --warmups 1 --out bench/results/2026-12-22-synthetic.json
```

Useful runner options: `--workloads fills_1m,params_1k`, `--impls rattle,python_optimized`, `--regen`, `--inputs-dir`, `--timeout-ms`. The runner never fetches data and exit status is 0 only when every requested implementation/workload/phase passes with zero failures. A missing binary is reported as `incomplete`.

## Long replay stability and fault injection

With the unproved cost harness built (`bazel build //rattle/cost_harness:cost_harness --override_module=rattle="$RATTLE"`):

```sh
node stability-checks.mjs
```

`stability-checks.mjs` runs two checks on synthetic data:

1. Long replay: streams 1,000,000 accepted cost fills through the compiled Rattle `cost_harness` three times, requires each run to exit 0 with output matching the JavaScript `stepCost` oracle SHA256 digest, and compares the three repeated digests. In the recorded run the input digest was `b6bc323e79181d3425c0eb6b7c5057f6da4bf102e547687312c8a2014f841a16`, expected result digest was `eb1e3255bc79b6c1dc71bb4d18be76b9354230708ecc4de0aa306d1818467875`, all three digests matched, the final state was `1000000 1000000024000000 0 0 24000000`, and there were 0 failures.
2. Fault injection: submits a 10-event whole batch covering sequence gap, invalid side, zero quantity, zero gross, insufficient cash, oversell, cost overflow, units overflow, realized overflow and sell cash overflow. The normal run must complete with zero differences against the reference reject lines (harness exit 0); a synthetic corrupted harness output that turns all `reject` lines into `ok` must be detected with 10 differences.

The command prints one JSON summary line, exits 0 only if both checks pass, and takes an optional harness path as `argv[2]`.

## Long-duration soak and resource observation

For a longer resource observation, with the same unproved cost harness built:

```sh
node soak-checks.mjs --fills 5000000 --repeats 3 --out bench/results/2026-12-22-soak.json
```

`soak-checks.mjs` generates a deterministic state+fill stream directly to a temporary input file (never held in memory as one string), computes the expected output SHA256 while streaming through the JavaScript `stepCost` oracle, and then runs the compiled Rattle `cost_harness` once per repeat with the input file as stdin and stdout redirected to a temporary output file. Each run is wrapped with GNU `/usr/bin/time -v` to record user+system CPU seconds and maximum resident set size; the output file is hashed in chunks and deleted before the next run. Defaults are 5,000,000 fills, 3 repeats, a 300,000 ms run timeout and a 128 MiB peak-RSS sanity bound. Options: optional positional harness path, `--fills`, `--repeats`, `--out`, `--timeout-ms`.

The recorded run in [results/2026-12-22-soak.json](results/2026-12-22-soak.json) passed: 5,000,000 fills repeated 3 times, 0 failures, failure rate 0. Input digest `95b80bfbf86d2fe757337aac10ae8c206dad8764aff2bc1a961f16760732095e`; expected and all three actual result digests `10e83382a8169df973d7e59044ec218c51bc2f9d394abb438550ed6969fbecc0`; final state `5000000 1000000120000000 0 0 120000000`. Per-run wall time P50 was 6,015.38 ms (min 6,006.29, max 6,041.08), CPU seconds P50 was 6.00 (min 5.99, max 6.02), peak RSS was 401,408 bytes on all three runs (`boundedMemory: true`), and throughput P50 was 831,202 fills/wall-second and 833,333 fills/CPU-second. These resource figures are synthetic and host-specific.
