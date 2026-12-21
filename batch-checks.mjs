import {chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {BATCH_FORMAT, parseBatch, runBatchComparison} from "./compare-batch.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const fixture = fileURLToPath(new URL("./batch-synthetic.json", import.meta.url));
const executable = process.argv[2] ?? join(root, "bazel-bin/rattle/cost_harness/cost_harness");
let checks = 0;
const expect = (condition, context) => {
  if (!condition) throw new Error(JSON.stringify(context));
  checks++;
};

const good = runBatchComparison({batchPath: fixture, executable});
expect(good.passed && good.manifest.complete, {good});
expect(good.manifest.outputComplete && !good.manifest.truncatedOutput, {manifest: good.manifest});
expect(good.manifest.differenceCount === 0 && good.manifest.differences.length === 0, {manifest: good.manifest});
expect(good.manifest.actual.caseCount === good.manifest.declared.caseCount, {manifest: good.manifest});
expect(good.manifest.actual.eventCount === good.manifest.declared.eventCount, {manifest: good.manifest});
expect(good.manifest.actual.inputDigest === good.manifest.declared.eventDigest, {manifest: good.manifest});

const text = readFileSync(fixture, "utf8");
const base = JSON.parse(text);
const tmp = mkdtempSync(join(tmpdir(), "rattle-quant-batch-"));
const write = (name, value) => {
  const path = join(tmp, name);
  writeFileSync(path, typeof value === "string" ? value : JSON.stringify(value));
  return path;
};

try {
  const missing = runBatchComparison({batchPath: join(tmp, "missing.json"), executable});
  expect(!missing.passed && !missing.manifest.complete && missing.manifest.error === "missing-or-unreadable-batch", {missing});

  const truncatedJson = write("truncated.json", text.slice(0, Math.floor(text.length / 2)));
  const badJson = runBatchComparison({batchPath: truncatedJson, executable});
  expect(!badJson.passed && !badJson.manifest.complete && badJson.manifest.error === "invalid-json", {badJson});

  const shortBatch = {...base, events: base.events.slice(0, -1)};
  const shortPath = write("short.json", shortBatch);
  const shortResult = runBatchComparison({batchPath: shortPath, executable});
  expect(!shortResult.passed && !shortResult.manifest.complete && shortResult.manifest.error === "incomplete-manifest", {shortResult});
  expect(shortResult.manifest.issues.some(issue => issue.includes("eventCount")), {shortResult});

  const badDigest = {...base, manifest: {...base.manifest, eventDigest: "0".repeat(64)}};
  const digestResult = runBatchComparison({batchPath: write("bad-digest.json", badDigest), executable});
  expect(!digestResult.passed && !digestResult.manifest.complete && digestResult.manifest.error === "incomplete-manifest", {digestResult});
  expect(digestResult.manifest.issues.some(issue => issue.includes("eventDigest")), {digestResult});

  const parsed = parseBatch(text);
  expect(parsed.ok && parsed.batch.format === BATCH_FORMAT, {parsed: {ok: parsed.ok}});
  const expectedLines = parsed.events.map(event => event.expectedLine);
  const truncatedOutput = runBatchComparison({
    batchPath: fixture,
    executable,
    spawn: () => ({status: 0, stdout: `${expectedLines.slice(0, -1).join("\n")}\n`, stderr: ""}),
  });
  expect(!truncatedOutput.passed && !truncatedOutput.manifest.complete, {truncatedOutput});
  expect(truncatedOutput.manifest.truncatedOutput && !truncatedOutput.manifest.outputComplete, {manifest: truncatedOutput.manifest});
  expect(truncatedOutput.manifest.differenceCount === 1 && truncatedOutput.manifest.differences[0].actual === null, {manifest: truncatedOutput.manifest});

  const nonzero = runBatchComparison({
    batchPath: fixture,
    executable,
    spawn: () => ({status: 3, stdout: `${expectedLines.join("\n")}\n`, stderr: "synthetic failure"}),
  });
  expect(!nonzero.passed && !nonzero.manifest.complete && nonzero.manifest.harness.status === 3, {nonzero});

  const missingExe = runBatchComparison({batchPath: fixture, executable: join(tmp, "no-such-harness")});
  expect(!missingExe.passed && !missingExe.manifest.complete && missingExe.manifest.error === "harness-error", {missingExe});

  const wrongLine = expectedLines.map((line, index) => index === 0 ? line.replace("ok ", "reject ") : line);
  const wrongOutput = runBatchComparison({
    batchPath: fixture,
    executable,
    spawn: () => ({status: 0, stdout: `${wrongLine.join("\n")}\n`, stderr: ""}),
  });
  expect(!wrongOutput.passed && wrongOutput.manifest.differenceCount === 1, {wrongOutput});

  const crashed = runBatchComparison({
    batchPath: fixture,
    executable,
    spawn: () => ({status: null, signal: "SIGKILL", stdout: "", stderr: ""}),
  });
  expect(
    !crashed.passed && !crashed.manifest.complete &&
    crashed.manifest.error === "harness-signal" && crashed.manifest.signal === "SIGKILL",
    {crashed},
  );

  const timeoutFake = runBatchComparison({
    batchPath: fixture,
    executable,
    timeoutMs: 100,
    spawn: () => ({
      error: Object.assign(new Error("spawnSync synthetic ETIMEDOUT"), {code: "ETIMEDOUT"}),
      status: null,
      signal: "SIGTERM",
      stdout: "",
      stderr: "",
    }),
  });
  expect(
    !timeoutFake.passed && !timeoutFake.manifest.complete &&
    timeoutFake.manifest.error === "harness-timeout" && timeoutFake.manifest.timeoutMs === 100,
    {timeoutFake},
  );

  const badTimeout = runBatchComparison({batchPath: fixture, executable, timeoutMs: 0});
  expect(!badTimeout.passed && badTimeout.manifest.error === "invalid-timeout", {badTimeout});

  const slowHarness = write("slow-harness.sh", "#!/bin/sh\nexec sleep 5\n");
  chmodSync(slowHarness, 0o755);
  const realTimeout = runBatchComparison({batchPath: fixture, executable: slowHarness, timeoutMs: 100});
  expect(
    !realTimeout.passed && !realTimeout.manifest.complete && realTimeout.manifest.error === "harness-timeout",
    {realTimeout},
  );

  const badEventBatch = {
    ...base,
    events: [{...base.events[0], fill: base.events[0].fill.slice(0, 4)}],
  };
  const badEvent = runBatchComparison({batchPath: write("bad-event.json", badEventBatch), executable});
  expect(!badEvent.passed && !badEvent.manifest.complete && badEvent.manifest.error === "invalid-event", {badEvent});

  const remote = runBatchComparison({batchPath: "https://example.invalid/batch.json", executable});
  expect(!remote.passed && !remote.manifest.complete && remote.manifest.error === "remote-batch-rejected", {remote});

  const noOffline = spawnSync(process.execPath, ["compare-batch.mjs", "--batch", fixture], {cwd: root, encoding: "utf8"});
  expect(noOffline.status === 2 && noOffline.stderr.includes("--offline"), {noOffline});
  const cli = spawnSync(process.execPath, ["compare-batch.mjs", "--offline", "--batch", fixture], {cwd: root, encoding: "utf8"});
  expect(cli.status === 0, {cli});
  const cliManifest = JSON.parse(cli.stdout);
  expect(cliManifest.complete && cliManifest.differenceCount === 0, {cliManifest});
  const cliTruncated = spawnSync(process.execPath, ["compare-batch.mjs", "--offline", "--batch", truncatedJson], {cwd: root, encoding: "utf8"});
  expect(cliTruncated.status === 1, {cliTruncated});
  const cliTruncatedManifest = JSON.parse(cliTruncated.stdout);
  expect(!cliTruncatedManifest.complete && cliTruncatedManifest.error === "invalid-json", {cliTruncatedManifest});
  const cliTimeout = spawnSync(
    process.execPath,
    ["compare-batch.mjs", "--offline", "--batch", fixture, "--harness", slowHarness, "--timeout-ms", "100"],
    {cwd: root, encoding: "utf8"},
  );
  expect(cliTimeout.status === 1, {cliTimeout});
  const cliTimeoutManifest = JSON.parse(cliTimeout.stdout);
  expect(!cliTimeoutManifest.complete && cliTimeoutManifest.error === "harness-timeout", {cliTimeoutManifest});
  const cliBadTimeout = spawnSync(
    process.execPath,
    ["compare-batch.mjs", "--offline", "--batch", fixture, "--timeout-ms", "0"],
    {cwd: root, encoding: "utf8"},
  );
  expect(cliBadTimeout.status === 2 && cliBadTimeout.stderr.includes("--timeout-ms"), {cliBadTimeout});
} finally {
  rmSync(tmp, {recursive: true, force: true});
}

console.log(JSON.stringify({batchChecks: checks}));
