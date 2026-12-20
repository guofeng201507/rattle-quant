// External amounts are canonical decimal strings, even for small values.
const MAX = (1n << 64n) - 1n;

function uint(s) {
  if (typeof s !== "string" || s.length > 20 || !/^(0|[1-9][0-9]*)$/.test(s))
    throw new TypeError("expected canonical unsigned decimal string");
  const n = BigInt(s);
  if (n > MAX) throw new RangeError("outside uint64");
  return n;
}

function tuple(row, size) {
  if (!Array.isArray(row) || row.length !== size)
    throw new TypeError("unexpected tuple length");
  return Array.from(row);
}

export function step(state, fill) {
  const [last, cash, units] = tuple(state, 3).map(uint);
  const [seq, side, quantity, amount, fee] = tuple(fill, 5);
  const [next, qty, gross, cost] = [seq, quantity, amount, fee].map(uint);
  const reject = reason => ({ok: false, state: [...state], reason});
  if (next !== last + 1n) return reject("sequence");
  if (side !== "BUY" && side !== "SELL") return reject("side");
  if (!qty || !gross) return reject("zero");
  const sign = side === "BUY" ? 1n : -1n;
  const balance = cash - sign * gross - cost;
  const inventory = units + sign * qty;
  if (balance < 0n || balance > MAX) return reject("cash");
  if (inventory < 0n || inventory > MAX) return reject("inventory");
  return {ok: true, state: [seq, String(balance), String(inventory)]};
}

export function replay(initial, fills) {
  tuple(initial, 3).forEach(uint);
  if (!Array.isArray(fills)) throw new TypeError("expected fill array");
  let state = [...initial];
  for (const [index, fill] of fills.entries()) {
    const result = step(state, fill);
    if (!result.ok) return {...result, index};
    state = result.state;
  }
  return {ok: true, state};
}
