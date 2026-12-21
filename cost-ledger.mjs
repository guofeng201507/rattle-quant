// External amounts are canonical decimal strings, even for small values.
const MAX_U64 = (1n << 64n) - 1n;
const MIN_I128 = -(1n << 127n);
const MAX_I128 = (1n << 127n) - 1n;

function uint(s) {
  if (typeof s !== "string" || s.length > 20 || !/^(0|[1-9][0-9]*)$/.test(s))
    throw new TypeError("expected canonical unsigned decimal string");
  const n = BigInt(s);
  if (n > MAX_U64) throw new RangeError("outside uint64");
  return n;
}

function sint(s) {
  if (typeof s !== "string" || !/^(0|-?[1-9][0-9]*)$/.test(s))
    throw new TypeError("expected canonical signed decimal string");
  const n = BigInt(s);
  if (n < MIN_I128 || n > MAX_I128) throw new RangeError("outside int128");
  return n;
}

function tuple(row, size) {
  if (!Array.isArray(row) || row.length !== size)
    throw new TypeError("unexpected tuple length");
  return Array.from(row);
}

export function stepCost(state, fill) {
  const decodedState = tuple(state, 5);
  const last = uint(decodedState[0]);
  const cash = uint(decodedState[1]);
  const units = uint(decodedState[2]);
  const cost = uint(decodedState[3]);
  const realized = sint(decodedState[4]);
  const [seq, side, quantity, amount, fee] = tuple(fill, 5);
  const [next, qty, gross, charge] = [seq, quantity, amount, fee].map(uint);
  const reject = reason => ({ok: false, state: [...state], reason});
  if (next !== last + 1n) return reject("sequence");
  if (side !== "BUY" && side !== "SELL") return reject("side");
  if (!qty || !gross) return reject("zero");

  if (side === "BUY") {
    if (gross + charge > cash) return reject("cash");
    if (units + qty > MAX_U64) return reject("inventory");
    if (cost + gross + charge > MAX_U64) return reject("cost");
    return {
      ok: true,
      state: [
        String(next),
        String(cash - gross - charge),
        String(units + qty),
        String(cost + gross + charge),
        String(realized),
      ],
    };
  }

  if (qty > units) return reject("inventory");
  const nextCash = cash + gross - charge;
  if (nextCash < 0n || nextCash > MAX_U64) return reject("cash");
  const removed = qty === units ? cost : (cost * qty) / units;
  const nextCost = cost - removed;
  const nextRealized = realized + (gross - charge) - removed;
  if (nextRealized < MIN_I128 || nextRealized > MAX_I128) return reject("realized");
  return {
    ok: true,
    state: [
      String(next),
      String(nextCash),
      String(units - qty),
      String(nextCost),
      String(nextRealized),
    ],
  };
}

export function replayCost(initial, fills) {
  tuple(initial, 5);
  if (!Array.isArray(fills)) throw new TypeError("expected fill array");
  let state = [...initial];
  for (const [index, fill] of fills.entries()) {
    const result = stepCost(state, fill);
    if (!result.ok) return {...result, index};
    state = result.state;
  }
  return {ok: true, state};
}
