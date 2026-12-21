// Cross-language comparison: Rattle ledger_harness against the JS reference.
// Usage: node compare.mjs [path-to-ledger_harness]
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {step} from "./ledger.mjs";

const executable = process.argv[2] ?? "bazel-bin/rattle/harness/ledger_harness";
const rows = JSON.parse(readFileSync(new URL("./vectors.json", import.meta.url), "utf8"));

const cases = [];
const add = (state, fill) => cases.push({state, fill});
for (const [state, fill] of rows) add(state, fill);

let smallDomain = 0;
for (const side of ["BUY", "SELL"])
for (let cash = 0; cash <= 6; ++cash)
for (let inventory = 0; inventory <= 6; ++inventory)
for (let qty = 0; qty <= 4; ++qty)
for (let gross = 0; gross <= 4; ++gross)
for (let fee = 0; fee <= 2; ++fee) {
  add(["0", String(cash), String(inventory)], ["1", side, String(qty), String(gross), String(fee)]);
  ++smallDomain;
}

const MAX = "18446744073709551615";
const boundary = [
  [["0", MAX, "1"], ["1", "SELL", "1", "2", "1"]],
  [["0", "0", MAX], ["1", "BUY", "1", "1", "0"]],
  [["0", "10", String((1n << 64n) - 2n)], ["1", "BUY", "1", "1", "0"]],
  [["0", MAX, "1"], ["1", "SELL", "1", MAX, MAX]],
  [["0", "0", "1"], ["1", "SELL", "1", MAX, String((1n << 64n) - 2n)]],
  [["0", MAX, "0"], ["1", "BUY", "1", MAX, "0"]],
  [["0", MAX, "0"], ["1", "BUY", "1", MAX, "1"]],
  [["0", MAX, "1"], ["1", "SELL", "1", "0", "1"]],
  [["18446744073709551614", "10", "0"], ["18446744073709551615", "BUY", "1", "1", "0"]],
];
for (const [state, fill] of boundary) add(state, fill);

const input = cases
  .map(({state: [last, cash, units], fill: [seq, side, qty, gross, fee]}) =>
    `${last} ${cash} ${units} ${seq} ${side} ${qty} ${gross} ${fee}\n`)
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
  const expected = step(state, fill);
  const expectedLine = `${expected.ok ? "ok" : "reject"} ${expected.state.join(" ")}`;
  if (lines[index] !== expectedLine) {
    diffs.push({index, state, fill, expected: expectedLine, actual: lines[index]});
  }
}
const summary = {
  vectors: rows.length,
  smallDomain,
  boundary: boundary.length,
  total: cases.length,
  inputDigest: createHash("sha256").update(input).digest("hex"),
  diffs: diffs.length,
  firstDiff: diffs[0] ?? null,
};
console.log(JSON.stringify(summary));
if (diffs.length) process.exit(1);
