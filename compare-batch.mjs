// Generic whole-batch replay comparison against the JS cost reference.
// Public runner only: the private read-only exporter and private traces stay private.
// Manual offline trigger only; remote batch paths are rejected.
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {stepCost} from "./cost-ledger.mjs";

export const BATCH_FORMAT = "rattle-quant-batch-v1";

function digest(text) {
  return createHash("sha256").update(text).digest("hex");
}

export function canonicalLine(event) {
  const {state, fill} = event;
  if (!Array.isArray(state) || state.length !== 5 || !state.every(v => typeof v === "string"))
    throw new TypeError("state must be five decimal strings");
  if (!Array.isArray(fill) || fill.length !== 5 || !fill.every(v => typeof v === "string"))
    throw new TypeError("fill must be five strings");
  return `${state[0]} ${state[1]} ${state[2]} ${state[3]} ${state[4]} ${fill[0]} ${fill[1]} ${fill[2]} ${fill[3]} ${fill[4]}\n`;
}

function expectedLine(state, fill) {
  const result = stepCost(state, fill);
  return `${result.ok ? "ok" : "reject"} ${result.state.join(" ")}`;
}

export function parseBatch(text) {
  let batch;
  try {
    batch = JSON.parse(text);
  } catch (error) {
    return {ok: false, error: "invalid-json", detail: error.message};
  }
  if (!batch || typeof batch !== "object" || Array.isArray(batch))
    return {ok: false, error: "invalid-batch"};
  if (batch.format !== BATCH_FORMAT)
    return {ok: false, error: "unknown-format", detail: String(batch.format)};
  if (typeof batch.batchId !== "string" || !batch.batchId)
    return {ok: false, error: "missing-batch-id"};
  if (!Array.isArray(batch.events))
    return {ok: false, error: "missing-events"};
  if (!batch.manifest || typeof batch.manifest !== "object" || Array.isArray(batch.manifest))
    return {ok: false, error: "missing-manifest"};

  const events = [];
  for (const [index, raw] of batch.events.entries()) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      return {ok: false, error: "invalid-event", detail: `event ${index} is not an object`};
    if (typeof raw.caseId !== "string" || !raw.caseId)
      return {ok: false, error: "invalid-event", detail: `event ${index} has no caseId`};
    if (!Number.isSafeInteger(raw.index) || raw.index < 0)
      return {ok: false, error: "invalid-event", detail: `event ${index} has invalid index`};
    let line;
    let expected;
    try {
      line = canonicalLine(raw);
      expected = expectedLine(raw.state, raw.fill);
    } catch (error) {
      return {ok: false, error: "invalid-event", detail: `event ${index}: ${error.message}`};
    }
    events.push({
      caseId: raw.caseId,
      index: raw.index,
      state: [...raw.state],
      fill: [...raw.fill],
      line,
      expectedLine: expected,
    });
  }

  const input = events.map(event => event.line).join("");
  const caseCount = new Set(events.map(event => event.caseId)).size;
  const eventCount = events.length;
  const inputDigest = digest(input);
  const declared = {
    caseCount: batch.manifest.caseCount,
    eventCount: batch.manifest.eventCount,
    eventDigest: batch.manifest.eventDigest,
  };
  const actual = {caseCount, eventCount, inputDigest};
  const issues = [];
  if (declared.caseCount !== caseCount)
    issues.push(`caseCount declared ${declared.caseCount}, actual ${caseCount}`);
  if (declared.eventCount !== eventCount)
    issues.push(`eventCount declared ${declared.eventCount}, actual ${eventCount}`);
  if (declared.eventDigest !== inputDigest)
    issues.push("eventDigest does not match the canonical event stream");
  if (issues.length)
    return {ok: false, error: "incomplete-manifest", issues, declared, actual};

  return {
    ok: true,
    batch,
    events,
    input,
    declared,
    actual,
  };
}

export function runBatchComparison({
  batchPath,
  executable = "bazel-bin/rattle/cost_harness/cost_harness",
  spawn = spawnSync,
  maxBuffer = 64 * 1024 * 1024,
  timeoutMs,
} = {}) {
  const fail = (error, extra = {}) => ({
    passed: false,
    manifest: {complete: false, error, ...extra},
  });
  if (typeof batchPath !== "string" || !batchPath)
    return fail("missing-batch-path");
  if (/^https?:\/\//i.test(batchPath))
    return fail("remote-batch-rejected");
  if (timeoutMs !== undefined && (!Number.isInteger(timeoutMs) || timeoutMs <= 0))
    return fail("invalid-timeout", {timeoutMs});

  let text;
  try {
    text = readFileSync(batchPath, "utf8");
  } catch (error) {
    return fail("missing-or-unreadable-batch", {detail: error.code ?? error.message});
  }

  const parsed = parseBatch(text);
  if (!parsed.ok) {
    return fail(parsed.error, {
      detail: parsed.detail,
      issues: parsed.issues,
      declared: parsed.declared,
      actual: parsed.actual,
    });
  }

  const {batch, events, input, declared, actual} = parsed;
  const spawnOptions = {input, encoding: "utf8", maxBuffer};
  if (timeoutMs !== undefined) spawnOptions.timeout = timeoutMs;
  const run = spawn(executable, [], spawnOptions);
  if (run.error) {
    if (run.error.code === "ETIMEDOUT" || timeoutMs !== undefined && run.error.message?.includes("ETIMEDOUT"))
      return fail("harness-timeout", {declared, actual, timeoutMs, detail: run.error.message});
    return fail("harness-error", {declared, actual, detail: run.error.message, code: run.error.code});
  }
  if (run.signal)
    return fail("harness-signal", {declared, actual, signal: run.signal, harness: {status: run.status ?? null, signal: run.signal}});

  const stdout = run.stdout ?? "";
  const stderr = (run.stderr ?? "").trim();
  const lines = stdout.split("\n");
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  const outputComplete = lines.length === events.length;
  const truncatedOutput = lines.length < events.length;
  const differences = [];
  for (let i = 0; i < events.length; ++i) {
    const event = events[i];
    const actualLine = i < lines.length ? lines[i] : null;
    if (actualLine !== event.expectedLine) {
      differences.push({
        eventIndex: i,
        caseId: event.caseId,
        caseEvent: event.index,
        state: event.state,
        fill: event.fill,
        expected: event.expectedLine,
        actual: actualLine,
      });
    }
  }
  const complete = outputComplete && run.status === 0;
  const passed = complete && differences.length === 0;
  return {
    passed,
    manifest: {
      format: batch.format,
      batchId: batch.batchId,
      complete,
      inputComplete: true,
      outputComplete,
      truncatedOutput,
      declared,
      actual,
      harness: {
        status: run.status,
        signal: run.signal ?? null,
        outputLines: lines.length,
        stderr,
      },
      differenceCount: differences.length,
      differences,
    },
  };
}

function parseArgs(argv) {
  const options = {offline: false, batch: undefined, harness: undefined, timeoutMs: undefined};
  for (let i = 0; i < argv.length; ++i) {
    const arg = argv[i];
    if (arg === "--offline") options.offline = true;
    else if (arg === "--batch") options.batch = argv[++i];
    else if (arg === "--harness") options.harness = argv[++i];
    else if (arg === "--timeout-ms") {
      options.timeoutMs = Number(argv[++i]);
      if (!Number.isInteger(options.timeoutMs) || options.timeoutMs <= 0)
        throw new Error("--timeout-ms must be a positive integer");
    }
    else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  if (!options.offline || !options.batch) {
    console.error("manual offline trigger required: node compare-batch.mjs --offline --batch <path> [--harness <path>] [--timeout-ms <ms>]");
    process.exit(2);
  }
  const result = runBatchComparison({
    batchPath: options.batch,
    executable: options.harness,
    timeoutMs: options.timeoutMs,
  });
  console.log(JSON.stringify(result.manifest));
  process.exit(result.passed ? 0 : 1);
}
