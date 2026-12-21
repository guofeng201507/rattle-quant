// Cross-language comparison: Rattle cost_harness against the JS cost reference.
// Usage: node compare-cost.mjs [path-to-cost_harness]
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {stepCost} from "./cost-ledger.mjs";

const executable = process.argv[2] ?? "bazel-bin/rattle/cost_harness/cost_harness";
const rows = JSON.parse(readFileSync(new URL("./vectors-cost.json", import.meta.url), "utf8"));

const cases = [];
const add = (state, fill) => cases.push({state, fill});
for (const [state, fill] of rows) add(state, fill);

let smallDomain = 0;
for (const side of ["BUY", "SELL"])
for (const cash of [0, 1, 3, 5])
for (const units of [0, 1, 2, 5])
for (const cost of [0, 1, 5])
for (const realized of ["-3", "0", "3"])
for (let qty = 0; qty <= 3; ++qty)
for (let gross = 0; gross <= 3; ++gross)
for (let fee = 0; fee <= 2; ++fee) {
  add(["0", String(cash), String(units), String(cost), realized],
    ["1", side, String(qty), String(gross), String(fee)]);
  ++smallDomain;
}

const U64_MAX = "18446744073709551615";
const I128_MIN = "-170141183460469231731687303715884105728";
const I128_MAX = "170141183460469231731687303715884105727";
const boundary = [
  [["0", U64_MAX, "1", "100", "0"], ["1", "SELL", "1", "2", "1"]],
  [["0", "0", U64_MAX, "100", "0"], ["1", "BUY", "1", "1", "0"]],
  [["0", "10", "0", U64_MAX, "0"], ["1", "BUY", "1", "1", "0"]],
  [["0", "10", "1", U64_MAX, "0"], ["1", "SELL", "1", "5", "0"]],
  [["0", "10", U64_MAX, U64_MAX, I128_MAX], ["1", "SELL", "1", "2", "1"]],
  [["0", "0", "1", "0", I128_MAX], ["1", "SELL", "1", "100", "0"]],
  [["0", "1000", "1", "100", I128_MIN], ["1", "SELL", "1", "1", "0"]],
  [["0", "10", "1", "100", "0"], ["1", "SELL", "1", "0", "1"]],
  [["0", U64_MAX, "1", "1", "0"], ["1", "SELL", "1", U64_MAX, U64_MAX]],
  [["0", "0", "1", "1", "0"], ["1", "SELL", "1", U64_MAX, "18446744073709551614"]],
];
for (const [state, fill] of boundary) add(state, fill);

const input = cases
  .map(({state: [last, cash, units, cost, realized], fill: [seq, side, qty, gross, fee]}) =>
    `${last} ${cash} ${units} ${cost} ${realized} ${seq} ${side} ${qty} ${gross} ${fee}\n`)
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
  const expected = stepCost(state, fill);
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
