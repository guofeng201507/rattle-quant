// Cross-language comparison: Rattle exec_harness against the JS execution reference.
// Usage: node compare-exec.mjs [path-to-exec_harness]
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {stepExec} from "./exec-ledger.mjs";

const executable = process.argv[2] ?? "bazel-bin/rattle/exec_harness/exec_harness";
const rows = JSON.parse(readFileSync(new URL("./vectors-exec.json", import.meta.url), "utf8"));

const cases = [];
const add = (state, fill) => cases.push({state, fill});
for (const [state, fill] of rows) add(state, fill);

let smallDomain = 0;
for (const side of ["BUY", "SELL"])
for (const orderQty of ["0", "1", "2", "3"])
for (const referencePrice of ["0", "1", "2"])
for (const filled of ["0", "1", "2", "3"])
for (const gross of ["0", "1"])
for (const fees of ["0", "1"])
for (const referenceNotional of ["0", "1"])
for (const qty of ["0", "1", "2"])
for (const fillGross of ["0", "1", "2"])
for (const fee of ["0", "1"]) {
  add([orderQty, side, referencePrice, filled, gross, fees, referenceNotional],
    [qty, fillGross, fee]);
  ++smallDomain;
}

const input = cases
  .map(({state: [orderQty, side, referencePrice, filled, gross, fees, referenceNotional],
         fill: [qty, fillGross, fee]}) =>
    `${orderQty} ${side} ${referencePrice} ${filled} ${gross} ${fees} ${referenceNotional} ${qty} ${fillGross} ${fee}\n`)
  .join("");
const run = spawnSync(executable, [], {input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024});
if (run.error) throw run.error;
if (run.status !== 0) {
  throw new Error(`harness exited ${run.status}: ${(run.stderr || "").trim()}`);
}
const lines = run.stdout.split("\n");
if (lines[lines.length - 1] === "") lines.pop();
if (lines.length !== cases.length) {
  throw new Error(`expected ${cases.length} result lines, got ${lines.length}`);
}

const diffs = [];
for (const [index, {state, fill}] of cases.entries()) {
  const expected = stepExec(state, fill);
  const expectedLine = `${expected.ok ? "ok" : "reject"} ${expected.state.join(" ")}`;
  if (lines[index] !== expectedLine) {
    diffs.push({index, state, fill, expected: expectedLine, actual: lines[index]});
  }
}
const summary = {
  vectors: rows.length,
  smallDomain,
  total: cases.length,
  inputDigest: createHash("sha256").update(input).digest("hex"),
  diffs: diffs.length,
  firstDiff: diffs[0] ?? null,
};
console.log(JSON.stringify(summary));
if (diffs.length) process.exit(1);
