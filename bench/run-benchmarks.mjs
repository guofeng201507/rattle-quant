// Reproducible same-host synthetic benchmark orchestrator.
// Usage: node bench/run-benchmarks.mjs [--repeats N] [--warmups N] [--out PATH]
// This script never fetches data and never reads outside the given local inputs.
import {accessSync, constants, existsSync, mkdirSync, mkdtempSync, openSync, closeSync, readFileSync, rmSync, statSync, writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {homedir, tmpdir, totalmem} from "node:os";
import {dirname, join, relative, resolve, isAbsolute} from "node:path";
import {fileURLToPath} from "node:url";
import {
  BAR_SPECS,
  FILL_COUNT,
  PARAM_FILLS,
  PARAM_SETS,
  WORKLOAD_NAMES,
  expectedResult,
  generateWorkloadFile,
} from "./workloads.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const TIME_BIN = "/usr/bin/time";
const FORMAT = "rattle-quant-benchmark-v1";

const WORKLOAD_OPS = {
  fills_1m: FILL_COUNT,
  bars_4h_3y: BAR_SPECS.bars_4h_3y.count,
  bars_1m_3y: BAR_SPECS.bars_1m_3y.count,
  params_1k: PARAM_SETS * PARAM_FILLS,
};

const WORKLOAD_UNIT = {
  fills_1m: "fill-steps",
  bars_4h_3y: "bar-visibility-checks",
  bars_1m_3y: "bar-visibility-checks",
  params_1k: "fill-steps",
};

function parseArgs(argv) {
  const options = {
    repeats: 20,
    warmups: 1,
    out: "bench-out/results.json",
    workloads: [...WORKLOAD_NAMES],
    impls: null,
    inputsDir: "bench-out/inputs",
    regen: false,
    timeoutMs: 300_000,
  };
  const positive = (name, value) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n <= 0) throw new Error(`${name} must be a positive integer`);
    return n;
  };
  const nonNegative = (name, value) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a non-negative integer`);
    return n;
  };
  for (let i = 0; i < argv.length; ++i) {
    const arg = argv[i];
    if (arg === "--repeats") options.repeats = positive(arg, argv[++i]);
    else if (arg === "--warmups") options.warmups = nonNegative(arg, argv[++i]);
    else if (arg === "--out") options.out = argv[++i];
    else if (arg === "--inputs-dir") options.inputsDir = argv[++i];
    else if (arg === "--timeout-ms") options.timeoutMs = positive(arg, argv[++i]);
    else if (arg === "--workloads") options.workloads = argv[++i].split(",").filter(Boolean);
    else if (arg === "--impls") options.impls = argv[++i].split(",").filter(Boolean);
    else if (arg === "--regen") options.regen = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  for (const name of options.workloads) {
    if (!WORKLOAD_NAMES.includes(name)) throw new Error(`unknown workload: ${name}`);
  }
  if (options.impls) {
    const known = ["python_baseline", "python_optimized", "rust", "rattle"];
    for (const id of options.impls) {
      if (!known.includes(id)) throw new Error(`unknown implementation: ${id}`);
    }
  }
  return options;
}

function resolveFromRoot(path) {
  return isAbsolute(path) ? path : resolve(root, path);
}

function displayPath(path) {
  const abs = resolveFromRoot(path);
  const rel = relative(root, abs);
  return rel && !rel.startsWith("..") ? rel : abs.split("/").pop();
}

function isExecutableFile(path) {
  try {
    const st = statSync(path);
    if (!st.isFile()) return false;
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function which(cmd) {
  if (cmd.includes("/")) return isExecutableFile(resolveFromRoot(cmd)) ? resolveFromRoot(cmd) : null;
  for (const dir of (process.env.PATH ?? "").split(":")) {
    if (!dir) continue;
    const candidate = join(dir, cmd);
    if (isExecutableFile(candidate)) return candidate;
  }
  return null;
}

function versionOf(cmd, args) {
  const bin = which(cmd);
  if (!bin) return null;
  const run = spawnSync(bin, args, {encoding: "utf8"});
  if (run.error || run.status !== 0) return null;
  const text = `${run.stdout ?? ""}${run.stderr ?? ""}`.trim();
  return text ? text.split("\n")[0] : null;
}

function collectEnvironment() {
  let cpuModel = null;
  try {
    const cpuinfo = readFileSync("/proc/cpuinfo", "utf8");
    const match = cpuinfo.match(/^model name\s*:\s*(.+)$/m);
    if (match) cpuModel = match[1].trim();
  } catch {}
  let rattleRevision = null;
  if (process.env.RATTLE) {
    const git = spawnSync("git", ["-C", process.env.RATTLE, "rev-parse", "HEAD"], {encoding: "utf8"});
    if (!git.error && git.status === 0) rattleRevision = git.stdout.trim();
  }
  let rustcVersion = versionOf("rustc", ["--version"]);
  if (!rustcVersion) rustcVersion = versionOf(join(homedir(), ".cargo/bin/rustc"), ["--version"]);
  return {
    timestamp: new Date().toISOString(),
    platform: process.platform,
    arch: process.arch,
    release: versionOf("uname", ["-r"]),
    cpuModel,
    logicalCpus: (versionOf("nproc", []) ? Number(versionOf("nproc", [])) : null),
    totalMemoryBytes: totalmem(),
    nodeVersion: process.version,
    pythonVersion: versionOf("python3", ["--version"]),
    rustcVersion,
    bazelVersion: versionOf("bazel", ["--version"]),
    rattleRevision,
    timeBinary: TIME_BIN,
    buildModes: {
      python: "python3, no -O flag (baseline and optimized script both interpreted)",
      rust: "rustc -O -C debuginfo=0 (single-threaded program)",
      rattle: "bazel build //rattle/bench_harness:bench_harness, proved=False, o3=True, whole_program=True",
    },
    threads: 1,
    runsSequential: true,
  };
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const rank = Math.ceil((p / 100) * sorted.length);
  const index = Math.min(sorted.length, Math.max(1, rank)) - 1;
  return sorted[index];
}

function stats(values) {
  if (!values.length) return {n: 0, p50: null, p95: null, p99: null, min: null, max: null};
  const sorted = [...values].sort((a, b) => a - b);
  return {
    n: sorted.length,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    min: sorted[0],
    max: sorted[sorted.length - 1],
  };
}

function round(value, digits = 6) {
  if (value === null || value === undefined || !Number.isFinite(value)) return value;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function parseTimeFile(text) {
  const user = text.match(/User time \(seconds\):\s*([0-9.]+)/);
  const system = text.match(/System time \(seconds\):\s*([0-9.]+)/);
  const rss = text.match(/Maximum resident set size \(kbytes\):\s*([0-9]+)/);
  if (!user || !system || !rss) return null;
  return {
    cpuSeconds: Number(user[1]) + Number(system[1]),
    peakRssBytes: Number(rss[1]) * 1024,
  };
}

function buildImplementations(options) {
  const python = which("python3");
  const baselineScript = resolveFromRoot("bench/python/baseline.py");
  const optimizedScript = resolveFromRoot("bench/python/optimized.py");
  const rustBin = resolveFromRoot("bench-out/bin/rust_bench");
  const rattleBin = resolveFromRoot("bazel-bin/rattle/bench_harness/bench_harness");

  const impls = [];
  const add = (id, label, command, available, reason, display) => {
    impls.push({
      id,
      label,
      command,
      display,
      available: Boolean(available),
      reason: available ? null : reason,
    });
  };
  const pythonOk = Boolean(python) && existsSync(baselineScript) && existsSync(optimizedScript);
  add(
    "python_baseline",
    "Python baseline",
    python ? [python, baselineScript] : [],
    pythonOk,
    python ? "missing benchmark script" : "python3 not found",
    `python3 bench/python/baseline.py`,
  );
  add(
    "python_optimized",
    "Python optimized",
    python ? [python, optimizedScript] : [],
    pythonOk,
    python ? "missing benchmark script" : "python3 not found",
    `python3 bench/python/optimized.py`,
  );
  add(
    "rust",
    "Rust",
    isExecutableFile(rustBin) ? [rustBin] : [],
    isExecutableFile(rustBin),
    "bench-out/bin/rust_bench not built",
    "bench-out/bin/rust_bench",
  );
  add(
    "rattle",
    "Rattle",
    isExecutableFile(rattleBin) ? [rattleBin] : [],
    isExecutableFile(rattleBin),
    "bazel-bin/rattle/bench_harness/bench_harness not built",
    "bazel-bin/rattle/bench_harness/bench_harness",
  );
  if (options.impls) return impls.filter(impl => options.impls.includes(impl.id));
  return impls;
}

function runOnce({command, workload, phase, inputPath, timeoutMs, timeFile, env}) {
  const fd = openSync(inputPath, "r");
  const wallStart = process.hrtime.bigint();
  let run;
  try {
    run = spawnSync(
      TIME_BIN,
      ["-v", "-o", timeFile, "--", ...command, workload, phase],
      {cwd: root, env, stdio: [fd, "pipe", "pipe"], encoding: "utf8", timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024},
    );
  } catch (error) {
    run = {error};
  } finally {
    closeSync(fd);
  }
  const externalWallNs = Number(process.hrtime.bigint() - wallStart);

  let timeText = null;
  try {
    timeText = readFileSync(timeFile, "utf8");
  } catch {}
  try {
    rmSync(timeFile, {force: true});
  } catch {}

  if (run.error) {
    const kind = run.error.code === "ETIMEDOUT" ? "timeout" : "spawn-error";
    return {ok: false, failure: {kind, detail: run.error.code ?? run.error.message}, externalWallNs};
  }
  if (run.signal) {
    return {ok: false, failure: {kind: "signal", detail: run.signal}, externalWallNs};
  }
  if (run.status !== 0) {
    return {ok: false, failure: {kind: "exit-nonzero", detail: `status ${run.status}`}, externalWallNs};
  }
  const stdoutLines = (run.stdout ?? "").split("\n").map(line => line.trim()).filter(Boolean);
  if (stdoutLines.length !== 1) {
    return {ok: false, failure: {kind: "unexpected-output", detail: `stdout lines ${stdoutLines.length}`}, externalWallNs};
  }
  const stderr = run.stderr ?? "";
  const timing = stderr.match(/compute_ns=([0-9]+)/);
  if (!timing) {
    return {ok: false, failure: {kind: "missing-compute-ns", detail: "compute_ns not found"}, externalWallNs, stdoutLine: stdoutLines[0]};
  }
  const parsedTime = timeText === null ? null : parseTimeFile(timeText);
  if (!parsedTime) {
    return {ok: false, failure: {kind: "missing-time-stats", detail: "GNU time statistics not parsed"}, externalWallNs, stdoutLine: stdoutLines[0]};
  }
  return {
    ok: true,
    failure: null,
    stdoutLine: stdoutLines[0],
    metrics: {
      internalNs: Number(timing[1]),
      externalWallNs,
      cpuSeconds: parsedTime.cpuSeconds,
      peakRssBytes: parsedTime.peakRssBytes,
    },
  };
}

function resultStatus(failures, attempts) {
  if (failures > 0) return "failed";
  if (attempts > 0) return "passed";
  return "incomplete";
}

function summarizeResult({workload, phase, implementation, operations, attempts, failures, successMetrics, failuresSeen}) {
  const internalNs = successMetrics.map(m => m.internalNs);
  const externalWallNs = successMetrics.map(m => m.externalWallNs);
  const cpuSeconds = successMetrics.map(m => m.cpuSeconds);
  const peakRssBytes = successMetrics.map(m => m.peakRssBytes);
  const internal = stats(internalNs);
  const external = stats(externalWallNs);
  const primary = phase === "kernel" ? internal : external;
  const status = resultStatus(failures, attempts);
  return {
    workload,
    phase,
    implementation,
    status,
    operations,
    attempts,
    successes: successMetrics.length,
    failures,
    failureRate: attempts ? round(failures / attempts, 6) : null,
    primaryLatencyNs: primary,
    internalNs: internal,
    externalWallNs: external,
    cpuSeconds: stats(cpuSeconds),
    peakRssBytes: stats(peakRssBytes),
    throughputOpsPerSec: primary.p50 ? round(operations / (primary.p50 / 1e9), 3) : null,
    samples: {
      internalNs,
      externalWallNs,
      cpuSeconds,
      peakRssBytes,
    },
    failuresSeen,
  };
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    return 2;
  }

  const inputsDir = resolveFromRoot(options.inputsDir);
  mkdirSync(inputsDir, {recursive: true});
  mkdirSync(join(root, "bench-out"), {recursive: true});

  if (!isExecutableFile(TIME_BIN)) {
    const output = {
      format: FORMAT,
      status: "incomplete",
      reason: `${TIME_BIN} is required for CPU and peak-memory measurement`,
      environment: collectEnvironment(),
    };
    const outPath = resolveFromRoot(options.out);
    mkdirSync(dirname(outPath), {recursive: true});
    writeFileSync(outPath, `${JSON.stringify(output, null, 2)}\n`);
    console.error(JSON.stringify({status: output.status, reason: output.reason}));
    return 1;
  }

  const workloadMeta = {};
  for (const name of options.workloads) {
    const inputPath = join(inputsDir, `${name}.txt`);
    if (options.regen || !existsSync(inputPath)) generateWorkloadFile(name, inputPath);
    const data = readFileSync(inputPath);
    workloadMeta[name] = {
      operations: WORKLOAD_OPS[name],
      unit: WORKLOAD_UNIT[name],
      inputFile: displayPath(inputPath),
      inputBytes: data.byteLength,
      inputDigest: createHash("sha256").update(data).digest("hex"),
      expectedResult: expectedResult(name),
    };
    console.error(`[bench] prepared ${name}: ${workloadMeta[name].inputBytes} bytes, ${workloadMeta[name].operations} ops`);
  }

  const environment = collectEnvironment();
  const impls = buildImplementations(options);
  const implementations = {};
  for (const impl of impls) {
    implementations[impl.id] = {
      label: impl.label,
      command: impl.display,
      status: impl.available ? "planned" : "incomplete",
      reason: impl.reason,
    };
  }

  const env = {
    ...process.env,
    LC_ALL: "C",
    OMP_NUM_THREADS: "1",
    RAYON_NUM_THREADS: "1",
  };

  const tmp = mkdtempSync(join(tmpdir(), "rattle-quant-bench-"));
  const results = [];
  let totalAttempts = 0;
  let totalFailures = 0;
  try {
    for (const impl of impls) {
      for (const workload of options.workloads) {
        for (const phase of ["kernel", "e2e"]) {
          const meta = workloadMeta[workload];
          if (!impl.available) {
            results.push({
              workload,
              phase,
              implementation: impl.id,
              status: "incomplete",
              reason: impl.reason,
              operations: meta.operations,
              attempts: 0,
              successes: 0,
              failures: 0,
              failureRate: null,
            });
            continue;
          }

          const inputPath = join(inputsDir, `${workload}.txt`);
          const successMetrics = [];
          const failuresSeen = [];
          let attempts = 0;
          let failures = 0;
          let runIndex = 0;
          const planned = options.warmups + options.repeats;
          // Warmups are verified for correctness and counted as attempts, but are not timed in percentiles.
          while (runIndex < planned) {
            const isMeasured = runIndex >= options.warmups;
            const timeFile = join(tmp, `time-${impl.id}-${workload}-${phase}-${runIndex}.txt`);
            const run = runOnce({
              command: impl.command,
              workload,
              phase,
              inputPath,
              timeoutMs: options.timeoutMs,
              timeFile,
              env,
            });
            attempts++;
            let failure = run.failure;
            if (!failure && run.stdoutLine !== meta.expectedResult) {
              failure = {
                kind: "output-mismatch",
                detail: "result line differs from JavaScript oracle",
                actual: run.stdoutLine.slice(0, 200),
              };
            }
            if (failure) {
              failures++;
              if (failuresSeen.length < 3) failuresSeen.push({run: runIndex, measured: isMeasured, ...failure});
            } else if (isMeasured) {
              successMetrics.push(run.metrics);
            }
            runIndex++;
          }

          totalAttempts += attempts;
          totalFailures += failures;
          const result = summarizeResult({
            workload,
            phase,
            implementation: impl.id,
            operations: meta.operations,
            attempts,
            failures,
            successMetrics,
            failuresSeen,
          });
          results.push(result);
          console.error(
            `[bench] ${impl.id} ${workload} ${phase}: status=${result.status} ` +
            `p50=${result.primaryLatencyNs.p50}ns failures=${failures}/${attempts}`
          );
        }
      }
    }
  } finally {
    rmSync(tmp, {recursive: true, force: true});
  }

  for (const impl of impls) {
    const related = results.filter(r => r.implementation === impl.id);
    if (!impl.available) implementations[impl.id].status = "incomplete";
    else if (related.some(r => r.status === "failed")) implementations[impl.id].status = "failed";
    else if (related.some(r => r.status === "passed")) implementations[impl.id].status = "passed";
    else implementations[impl.id].status = "incomplete";
  }

  const speedups = {};
  for (const workload of options.workloads) {
    speedups[workload] = {};
    for (const phase of ["kernel", "e2e"]) {
      const byImpl = {};
      for (const result of results) {
        if (result.workload === workload && result.phase === phase && result.status === "passed") {
          byImpl[result.implementation] = result.primaryLatencyNs.p50;
        }
      }
      const entry = {};
      const pair = (name, numerator, denominator) => {
        if (Number.isFinite(byImpl[numerator]) && Number.isFinite(byImpl[denominator]) && byImpl[denominator] > 0) {
          entry[name] = round(byImpl[numerator] / byImpl[denominator], 3);
        }
      };
      pair("python_optimized_vs_python_baseline", "python_baseline", "python_optimized");
      pair("rust_vs_python_optimized", "python_optimized", "rust");
      pair("rattle_vs_python_optimized", "python_optimized", "rattle");
      pair("rust_vs_python_baseline", "python_baseline", "rust");
      pair("rattle_vs_python_baseline", "python_baseline", "rattle");
      pair("rattle_vs_rust", "rust", "rattle");
      speedups[workload][phase] = entry;
    }
  }

  const availabilityIncomplete = impls.some(impl => !impl.available);
  const status = totalFailures > 0 ? "failed" : (availabilityIncomplete ? "incomplete" : "passed");

  const output = {
    format: FORMAT,
    status,
    environment,
    protocol: {
      source: "synthetic-only",
      workloads: workloadMeta,
      metricDefinitions: {
        kernel: "in-process monotonic timer around the hot ledger/visibility loop only; input is parsed before the timer; process startup, parsing, CPU seconds and peak RSS come from the whole invocation",
        e2e: "external wall time from spawning the process through exit, reading canonical stdin from a file and writing the result line; CPU seconds and peak RSS come from GNU time for that invocation",
        percentile: "nearest-rank: sorted sample index ceil(p/100 * n), 1-based",
        throughput: "operations divided by primary P50 latency in seconds",
        failureRate: "failed runs divided by all warmup plus measured runs; warmups are excluded from latency percentiles",
        cpuSeconds: "GNU time user plus system seconds for the whole invocation",
        peakMemory: "GNU time maximum resident set size for the whole invocation",
      },
      warmups: options.warmups,
      repeats: options.repeats,
      threads: 1,
      runsSequential: true,
      timeoutMs: options.timeoutMs,
    },
    implementations,
    results,
    summary: {
      totalAttempts,
      totalFailures,
      failureRate: totalAttempts ? round(totalFailures / totalAttempts, 6) : null,
      speedups,
    },
  };

  const outPath = resolveFromRoot(options.out);
  mkdirSync(dirname(outPath), {recursive: true});
  writeFileSync(outPath, `${JSON.stringify(output, null, 2)}\n`);
  console.log(JSON.stringify({
    status,
    totalAttempts,
    totalFailures,
    failureRate: output.summary.failureRate,
    out: displayPath(outPath),
  }));
  return status === "passed" ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(main());
}
