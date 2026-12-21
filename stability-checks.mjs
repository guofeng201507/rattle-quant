// Long-duration replay stability and synthetic fault-injection checks.
// Uses only synthetic inputs and the local unproved cost_harness binary.
import {createHash} from "node:crypto";
import {mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {stepCost} from "./cost-ledger.mjs";
import {BATCH_FORMAT, canonicalLine, runBatchComparison} from "./compare-batch.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const executable = process.argv[2] ?? join(root, "bazel-bin/rattle/cost_harness/cost_harness");
const INITIAL_CASH = "1000000000000000";
const LONG_FILLS = 1_000_000;
const LONG_REPEATS = 3;
const U64_MAX = "18446744073709551615";
const I128_MAX = "170141183460469231731687303715884105727";

const sha256 = text => createHash("sha256").update(text).digest("hex");
let checks = 0;
const expect = (condition, context) => {
  if (!condition) throw new Error(JSON.stringify(context));
  checks++;
};

function buildLongReplay() {
  let state = ["0", INITIAL_CASH, "0", "0", "0"];
  const inputLines = [];
  const outputHash = createHash("sha256");
  for (let i = 0; i < LONG_FILLS; ++i) {
    const m = i % 4;
    const side = m < 2 ? "BUY" : "SELL";
    const gross = m === 2 ? "1100" : "1000";
    const fill = [String(i + 1), side, "2", gross, "1"];
    inputLines.push(`${state.join(" ")} ${fill.join(" ")}\n`);
    const result = stepCost(state, fill);
    if (!result.ok) throw new Error(`long replay oracle rejected at ${i}: ${result.reason}`);
    state = result.state;
    outputHash.update(`ok ${state.join(" ")}\n`);
  }
  const input = inputLines.join("");
  return {
    input,
    inputDigest: sha256(input),
    expectedResultDigest: outputHash.digest("hex"),
    expectedLastState: state.join(" "),
  };
}

function runLongReplay(executable) {
  const replay = buildLongReplay();
  const resultDigests = [];
  let failures = 0;
  const failureSamples = [];
  for (let run = 0; run < LONG_REPEATS; ++run) {
    const child = spawnSync(executable, [], {
      input: replay.input,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      timeout: 120_000,
    });
    if (child.error) {
      failures++;
      if (failureSamples.length < 3)
        failureSamples.push({run, kind: "error", detail: child.error.code ?? child.error.message});
      continue;
    }
    if (child.signal || child.status !== 0) {
      failures++;
      if (failureSamples.length < 3)
        failureSamples.push({run, kind: "exit", status: child.status, signal: child.signal ?? null});
      continue;
    }
    const digest = sha256(child.stdout ?? "");
    resultDigests.push(digest);
    if (digest !== replay.expectedResultDigest) {
      failures++;
      if (failureSamples.length < 3)
        failureSamples.push({run, kind: "digest-mismatch", digest});
    }
  }
  const passed = failures === 0 && resultDigests.length === LONG_REPEATS &&
    resultDigests.every(digest => digest === replay.expectedResultDigest);
  return {
    fills: LONG_FILLS,
    repeats: LONG_REPEATS,
    inputDigest: replay.inputDigest,
    expectedResultDigest: replay.expectedResultDigest,
    expectedLastState: replay.expectedLastState,
    resultDigests,
    attempts: LONG_REPEATS,
    failures,
    failureRate: failures / LONG_REPEATS,
    failureSamples,
    passed,
  };
}

function buildFaultBatch() {
  const cases = [
    {caseId: "sequence-gap", state: ["5", "1000", "0", "0", "0"], fill: ["7", "BUY", "1", "10", "0"]},
    {caseId: "invalid-side", state: ["0", "1000", "0", "0", "0"], fill: ["1", "HOLD", "1", "10", "0"]},
    {caseId: "zero-qty", state: ["0", "1000", "0", "0", "0"], fill: ["1", "BUY", "0", "10", "0"]},
    {caseId: "zero-gross", state: ["0", "1000", "0", "0", "0"], fill: ["1", "BUY", "1", "0", "0"]},
    {caseId: "insufficient-cash", state: ["0", "5", "0", "0", "0"], fill: ["1", "BUY", "1", "10", "0"]},
    {caseId: "oversell", state: ["0", "1000", "0", "0", "0"], fill: ["1", "SELL", "1", "10", "0"]},
    {caseId: "cost-overflow", state: ["0", "10", "0", U64_MAX, "0"], fill: ["1", "BUY", "1", "1", "0"]},
    {caseId: "units-overflow", state: ["0", "10", U64_MAX, "0", "0"], fill: ["1", "BUY", "1", "1", "0"]},
    {caseId: "realized-overflow", state: ["0", "0", "1", "0", I128_MAX], fill: ["1", "SELL", "1", "2", "0"]},
    {caseId: "sell-cash-overflow", state: ["0", U64_MAX, "1", "0", "0"], fill: ["1", "SELL", "1", "1", "0"]},
  ];
  const events = cases.map(item => ({
    caseId: item.caseId,
    index: 0,
    state: item.state,
    fill: item.fill,
  }));
  const input = events.map(event => canonicalLine(event)).join("");
  return {
    caseIds: cases.map(item => item.caseId),
    batch: {
      format: BATCH_FORMAT,
      batchId: "stability-fault-batch",
      events,
      manifest: {
        caseCount: events.length,
        eventCount: events.length,
        eventDigest: sha256(input),
      },
    },
  };
}

function runFaultInjection(executable) {
  const {batch, caseIds} = buildFaultBatch();
  const tmp = mkdtempSync(join(tmpdir(), "rattle-quant-stability-"));
  try {
    const batchPath = join(tmp, "fault-batch.json");
    writeFileSync(batchPath, JSON.stringify(batch));
    const normal = runBatchComparison({batchPath, executable});
    expect(normal.passed && normal.manifest.complete, {normal});
    expect(normal.manifest.differenceCount === 0 && normal.manifest.harness.status === 0, {manifest: normal.manifest});
    expect(normal.manifest.actual.eventCount === caseIds.length, {manifest: normal.manifest});

    const expectedLines = caseIds.map((_, index) => {
      const event = batch.events[index];
      const result = stepCost(event.state, event.fill);
      return `${result.ok ? "ok" : "reject"} ${result.state.join(" ")}`;
    });
    const corrupted = runBatchComparison({
      batchPath,
      executable,
      spawn: () => ({
        status: 0,
        stdout: `${expectedLines.map(line => line.replace(/^reject /, "ok ")).join("\n")}\n`,
        stderr: "",
      }),
    });
    expect(!corrupted.passed && corrupted.manifest.differenceCount === caseIds.length, {corrupted});
    expect(
      corrupted.manifest.differences.every(item => item.expected.startsWith("reject ") && item.actual.startsWith("ok ")),
      {differences: corrupted.manifest.differences},
    );
    return {
      cases: caseIds.length,
      caseIds,
      batchPassed: normal.passed,
      differenceCount: normal.manifest.differenceCount,
      corruptedDetected: !corrupted.passed,
      corruptedDifferenceCount: corrupted.manifest.differenceCount,
      passed: true,
    };
  } finally {
    rmSync(tmp, {recursive: true, force: true});
  }
}

const longReplay = runLongReplay(executable);
const faultInjection = runFaultInjection(executable);
const passed = longReplay.passed && faultInjection.passed;
const summary = {
  status: passed ? "passed" : "failed",
  longReplay,
  faultInjection,
  checks,
};
console.log(JSON.stringify(summary));
process.exit(passed ? 0 : 1);
