// Cross-language comparison: Rattle order_harness against the JS order reference.
// Usage: node compare-order.mjs [path-to-order_harness]
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {stepOrder, cancelOrder} from "./order-ledger.mjs";

const executable = process.argv[2] ?? "bazel-bin/rattle/order_harness/order_harness";
const vectors = JSON.parse(readFileSync(new URL("./vectors-order.json", import.meta.url), "utf8"));

const cases = [];
const addFill = (state, fill) => cases.push({kind: "F", state, fill});
const addCancel = state => cases.push({kind: "C", state});
for (const [state, fill] of vectors.fills) addFill(state, fill);
for (const [state] of vectors.cancels) addCancel(state);

let smallDomain = 0;
for (const side of ["BUY", "SELL"])
for (const cancelled of ["false", "true"])
for (const orderQty of ["0", "1", "2"])
for (const limitPrice of ["0", "1", "2"])
for (const referencePrice of ["0", "1"])
for (const filled of ["0", "1", "2"])
for (const grossTotal of ["0", "1"])
for (const feesTotal of ["0", "1"])
for (const referenceNotional of ["0", "1"])
for (const maxNotional of ["0", "1"])
for (const qty of ["0", "1", "2"])
for (const fillGross of ["0", "1", "2"])
for (const fee of ["0", "1"]) {
  const state = [orderQty, side, limitPrice, referencePrice, filled, grossTotal,
                 feesTotal, referenceNotional, maxNotional, cancelled];
  addFill(state, [qty, fillGross, fee]);
  ++smallDomain;
}

let cancelDomain = 0;
for (const side of ["BUY", "SELL"])
for (const cancelled of ["false", "true"])
for (const orderQty of ["0", "1", "2"])
for (const filled of ["0", "1", "2"]) {
  addCancel([orderQty, side, "100", "95", filled, "0", "0", "0", "1000", cancelled]);
  ++cancelDomain;
}

const input = cases
  .map(({kind, state, fill}) => {
    if (kind === "F") {
      const [orderQty, side, limitPrice, referencePrice, filled, gross, fees,
             referenceNotional, maxNotional, cancelled] = state;
      const [qty, fillGross, fee] = fill;
      return `F ${orderQty} ${side} ${limitPrice} ${referencePrice} ${filled} ${gross} ${fees} ${referenceNotional} ${maxNotional} ${cancelled} ${qty} ${fillGross} ${fee}\n`;
    }
    return `C ${state.join(" ")}\n`;
  })
  .join("");
const run = spawnSync(executable, [], {input, encoding: "utf8", maxBuffer: 128 * 1024 * 1024});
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
for (const [index, entry] of cases.entries()) {
  const expected = entry.kind === "F"
    ? stepOrder(entry.state, entry.fill)
    : cancelOrder(entry.state);
  const expectedLine = `${expected.ok ? "ok" : "reject"} ${expected.state.join(" ")}`;
  if (lines[index] !== expectedLine) {
    diffs.push({index, ...entry, expected: expectedLine, actual: lines[index]});
  }
}
const summary = {
  fillVectors: vectors.fills.length,
  cancelVectors: vectors.cancels.length,
  fillSmallDomain: smallDomain,
  cancelDomain,
  total: cases.length,
  inputDigest: createHash("sha256").update(input).digest("hex"),
  diffs: diffs.length,
  firstDiff: diffs[0] ?? null,
};
console.log(JSON.stringify(summary));
if (diffs.length) process.exit(1);
