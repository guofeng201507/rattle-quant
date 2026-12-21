// Deterministic long-duration synthetic replay soak with resource observation.
// Streams a generated state+fill file through the local unproved cost_harness.
import {createHash} from "node:crypto";
import {
  closeSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {stepCost} from "./cost-ledger.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const TIME_BIN = "/usr/bin/time";
const DEFAULT_FILLS = 5_000_000;
const DEFAULT_REPEATS = 3;
const MAX_PEAK_RSS_BYTES = 128 * 1024 * 1024;
const INITIAL_CASH = "1000000000000000";
const CHUNK_BYTES = 1 << 20;

function parseArgs(argv) {
  const options = {
    executable: join(root, "bazel-bin/rattle/cost_harness/cost_harness"),
    fills: DEFAULT_FILLS,
    repeats: DEFAULT_REPEATS,
    out: null,
    timeoutMs: 300_000,
  };
  const positive = (name, value) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n <= 0) throw new Error(`${name} must be a positive integer`);
    return n;
  };
  let positional = false;
  for (let i = 0; i < argv.length; ++i) {
    const arg = argv[i];
    if (arg === "--fills") options.fills = positive(arg, argv[++i]);
    else if (arg === "--repeats") options.repeats = positive(arg, argv[++i]);
    else if (arg === "--out") options.out = argv[++i];
    else if (arg === "--timeout-ms") options.timeoutMs = positive(arg, argv[++i]);
    else if (arg.startsWith("--")) throw new Error(`unknown argument: ${arg}`);
    else if (!positional) {
      options.executable = arg;
      positional = true;
    } else throw new Error(`unexpected argument: ${arg}`);
  }
  return options;
}

function buildSoakInput(inputPath, fills) {
  let state = ["0", INITIAL_CASH, "0", "0", "0"];
  const inputHash = createHash("sha256");
  const outputHash = createHash("sha256");
  const fd = openSync(inputPath, "w");
  const lines = [];
  let chunkBytes = 0;
  const flush = () => {
    if (!lines.length) return;
    const text = lines.join("");
    inputHash.update(text);
    writeSync(fd, text);
    lines.length = 0;
    chunkBytes = 0;
  };
  try {
    for (let i = 0; i < fills; ++i) {
      const m = i % 4;
      const side = m < 2 ? "BUY" : "SELL";
      const gross = m === 2 ? "1100" : "1000";
      const fill = [String(i + 1), side, "2", gross, "1"];
      const line = `${state.join(" ")} ${fill.join(" ")}\n`;
      lines.push(line);
      chunkBytes += line.length;
      const result = stepCost(state, fill);
      if (!result.ok) throw new Error(`soak oracle rejected at ${i}: ${result.reason}`);
      state = result.state;
      outputHash.update(`ok ${state.join(" ")}\n`);
      if (chunkBytes >= CHUNK_BYTES) flush();
    }
    flush();
  } finally {
    closeSync(fd);
  }
  return {
    inputDigest: inputHash.digest("hex"),
    expectedResultDigest: outputHash.digest("hex"),
    expectedLastState: state.join(" "),
  };
}

function sha256File(path) {
  const hash = createHash("sha256");
  const fd = openSync(path, "r");
  const buffer = Buffer.allocUnsafe(CHUNK_BYTES);
  try {
    let read = 0;
    while ((read = readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(read === buffer.length ? buffer : buffer.subarray(0, read));
    }
  } finally {
    closeSync(fd);
  }
  return hash.digest("hex");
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

function runOnce({executable, inputPath, outputPath, timeFile, timeoutMs}) {
  const inputFd = openSync(inputPath, "r");
  const outputFd = openSync(outputPath, "w");
  const wallStart = process.hrtime.bigint();
  let child;
  try {
    child = spawnSync(
      TIME_BIN,
      ["-v", "-o", timeFile, "--", executable],
      {
        cwd: root,
        env: {
          ...process.env,
          LC_ALL: "C",
          OMP_NUM_THREADS: "1",
          RAYON_NUM_THREADS: "1",
        },
        stdio: [inputFd, outputFd, "pipe"],
        encoding: "utf8",
        timeout: timeoutMs,
        maxBuffer: 4 * 1024 * 1024,
      },
    );
  } catch (error) {
    child = {error};
  } finally {
    closeSync(inputFd);
    closeSync(outputFd);
  }
  const wallNs = Number(process.hrtime.bigint() - wallStart);
  if (child.error) {
    return {
      ok: false,
      failure: {
        kind: child.error.code === "ETIMEDOUT" ? "timeout" : "spawn-error",
        detail: child.error.code ?? child.error.message,
      },
      wallNs,
    };
  }
  if (child.signal) {
    return {ok: false, failure: {kind: "signal", detail: child.signal}, wallNs};
  }
  if (child.status !== 0) {
    return {
      ok: false,
      failure: {kind: "exit-nonzero", detail: `status ${child.status}`, stderr: (child.stderr ?? "").slice(0, 200)},
      wallNs,
    };
  }
  let timeText = null;
  try {
    timeText = readFileSync(timeFile, "utf8");
  } catch {}
  const parsed = timeText === null ? null : parseTimeFile(timeText);
  if (!parsed) {
    return {ok: false, failure: {kind: "missing-time-stats", detail: "GNU time statistics not parsed"}, wallNs};
  }
  return {
    ok: true,
    failure: null,
    wallNs,
    cpuSeconds: parsed.cpuSeconds,
    peakRssBytes: parsed.peakRssBytes,
  };
}

function stats(values) {
  if (!values.length) return {n: 0, min: null, p50: null, max: null};
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil(0.5 * sorted.length);
  return {
    n: sorted.length,
    min: sorted[0],
    p50: sorted[Math.min(sorted.length, Math.max(1, rank)) - 1],
    max: sorted[sorted.length - 1],
  };
}

const options = parseArgs(process.argv.slice(2));
let checks = 0;

const timeCheck = spawnSync(TIME_BIN, ["--version"], {encoding: "utf8"});
if (timeCheck.error) {
  console.error(`${TIME_BIN} is required for CPU and peak-memory measurement`);
  process.exit(2);
}

const tmp = mkdtempSync(join(tmpdir(), "rattle-quant-soak-"));
let summary;
try {
  const inputPath = join(tmp, "soak-input.txt");
  const input = buildSoakInput(inputPath, options.fills);
  console.error(
    `[soak] prepared ${options.fills} fills: inputDigest=${input.inputDigest} expected=${input.expectedResultDigest}`
  );

  const resources = [];
  const resultDigests = [];
  const failureSamples = [];
  let successes = 0;
  let failures = 0;

  for (let run = 0; run < options.repeats; ++run) {
    const outputPath = join(tmp, `soak-output-${run}.txt`);
    const timeFile = join(tmp, `soak-time-${run}.txt`);
    const result = runOnce({
      executable: options.executable,
      inputPath,
      outputPath,
      timeFile,
      timeoutMs: options.timeoutMs,
    });
    let reason = result.failure ?? null;
    let digest = null;
    let digestMatches = false;
    if (result.ok) {
      digest = sha256File(outputPath);
      resultDigests.push(digest);
      digestMatches = digest === input.expectedResultDigest;
      if (!digestMatches) reason = {kind: "digest-mismatch", detail: digest};
      else if (result.peakRssBytes <= 0 || result.peakRssBytes > MAX_PEAK_RSS_BYTES) {
        reason = {
          kind: "resource-bound",
          detail: `peakRssBytes=${result.peakRssBytes} limit=${MAX_PEAK_RSS_BYTES}`,
        };
      } else if (result.cpuSeconds < 0 || result.wallNs <= 0) {
        reason = {
          kind: "resource-observation",
          detail: `cpuSeconds=${result.cpuSeconds} wallNs=${result.wallNs}`,
        };
      }
    }
    const passedRun = result.ok && digestMatches && reason === null;
    if (result.ok && digestMatches) checks++;
    if (result.ok && result.peakRssBytes > 0 && result.peakRssBytes <= MAX_PEAK_RSS_BYTES) checks++;
    if (passedRun) successes++;
    else {
      failures++;
      if (failureSamples.length < 3) {
        failureSamples.push({run, ...reason});
      }
    }
    resources.push({
      run,
      status: passedRun ? "passed" : "failed",
      reason,
      wallNs: result.wallNs ?? null,
      cpuSeconds: result.cpuSeconds ?? null,
      peakRssBytes: result.peakRssBytes ?? null,
      fillsPerWallSecond:
        result.wallNs > 0 ? Math.round(options.fills / (result.wallNs / 1e9)) : null,
      fillsPerCpuSecond:
        result.cpuSeconds > 0
          ? Math.round(options.fills / result.cpuSeconds)
          : null,
      outputDigest: digest,
      digestMatches,
    });
    console.error(
      `[soak] run ${run + 1}/${options.repeats}: status=${passedRun ? "passed" : "failed"} ` +
        `wallMs=${result.wallNs ? (result.wallNs / 1e6).toFixed(1) : "n/a"} ` +
        `cpu=${result.cpuSeconds ?? "n/a"} peakRssBytes=${result.peakRssBytes ?? "n/a"}`
    );
    try {
      rmSync(outputPath, {force: true});
      rmSync(timeFile, {force: true});
    } catch {}
  }

  const passedMetrics = resources.filter(item => item.status === "passed");
  const finite = values => values.filter(Number.isFinite);
  const resourceSummary = {
    wallMs: stats(finite(passedMetrics.map(item => item.wallNs / 1e6))),
    cpuSeconds: stats(finite(passedMetrics.map(item => item.cpuSeconds))),
    peakRssBytes: stats(finite(passedMetrics.map(item => item.peakRssBytes))),
    fillsPerWallSecond: stats(finite(passedMetrics.map(item => item.fillsPerWallSecond))),
    fillsPerCpuSecond: stats(finite(passedMetrics.map(item => item.fillsPerCpuSecond))),
    peakRssLimitBytes: MAX_PEAK_RSS_BYTES,
    boundedMemory: passedMetrics.length === options.repeats &&
      passedMetrics.every(item => item.peakRssBytes <= MAX_PEAK_RSS_BYTES),
  };
  const allDigestsMatch = resultDigests.length === options.repeats &&
    resultDigests.every(digest => digest === input.expectedResultDigest);
  const passed = failures === 0 && successes === options.repeats && allDigestsMatch;
  if (allDigestsMatch) checks++;
  if (resourceSummary.boundedMemory) checks++;
  summary = {
    status: passed ? "passed" : "failed",
    soak: {
      fills: options.fills,
      repeats: options.repeats,
      attempts: options.repeats,
      successes,
      failures,
      failureRate: failures / options.repeats,
      inputDigest: input.inputDigest,
      expectedResultDigest: input.expectedResultDigest,
      expectedLastState: input.expectedLastState,
      resultDigests,
      allDigestsMatch,
      failureSamples,
      resources,
      resourceSummary,
      passed,
    },
    checks,
  };
} finally {
  rmSync(tmp, {recursive: true, force: true});
}

const text = JSON.stringify(summary);
if (options.out) {
  writeFileSync(options.out, `${JSON.stringify(summary, null, 2)}\n`);
}
console.log(text);
process.exit(summary.status === "passed" ? 0 : 1);
