// Offline order lifecycle reference: limit-price fills, partial fills,
// cancellation and a maximum gross notional. External amounts are strings.
const MAX_U64 = (1n << 64n) - 1n;

function uint(s) {
  if (typeof s !== "string" || s.length > 20 || !/^(0|[1-9][0-9]*)$/.test(s))
    throw new TypeError("expected canonical unsigned decimal string");
  const n = BigInt(s);
  if (n > MAX_U64) throw new RangeError("outside uint64");
  return n;
}

function boolText(s) {
  if (s === "false") return false;
  if (s === "true") return true;
  throw new TypeError("expected canonical boolean string");
}

function tuple(row, size) {
  if (!Array.isArray(row) || row.length !== size)
    throw new TypeError("unexpected tuple length");
  return Array.from(row);
}

function decodeState(state) {
  const raw = tuple(state, 10);
  const [orderQtyText, side, limitPriceText, referencePriceText, filledText,
         grossText, feesText, referenceNotionalText, maxNotionalText, cancelledText] = raw;
  const uintFields = [orderQtyText, limitPriceText, referencePriceText, filledText,
                      grossText, feesText, referenceNotionalText, maxNotionalText].map(uint);
  const cancelled = boolText(cancelledText);
  return {
    raw,
    side,
    cancelled,
    orderQty: uintFields[0],
    limitPrice: uintFields[1],
    referencePrice: uintFields[2],
    filled: uintFields[3],
    grossTotal: uintFields[4],
    feesTotal: uintFields[5],
    referenceNotional: uintFields[6],
    maxNotional: uintFields[7],
  };
}

export function decodeOrderState(state) {
  return decodeState(state);
}

export function stepOrder(state, fill) {
  const d = decodeState(state);
  const [qtyText, grossTextFill, feeText] = tuple(fill, 3);
  const [qty, gross, fee] = [qtyText, grossTextFill, feeText].map(uint);
  const reject = reason => ({ok: false, state: [...state], reason});
  if (d.side !== "BUY" && d.side !== "SELL") return reject("side");
  if (d.cancelled) return reject("cancelled");
  if (!qty || !gross) return reject("zero");
  if (d.filled > d.orderQty) return reject("state");
  if (qty > d.orderQty - d.filled) return reject("overfill");
  const limitValue = d.limitPrice * qty;
  if (limitValue > MAX_U64) return reject("limit");
  if (d.side === "BUY" ? gross > limitValue : limitValue > gross) return reject("limit");
  const nextGross = d.grossTotal + gross;
  if (nextGross > MAX_U64) return reject("gross");
  if (nextGross > d.maxNotional) return reject("risk");
  const nextFees = d.feesTotal + fee;
  if (nextFees > MAX_U64) return reject("fees");
  const referenceValue = d.referencePrice * qty;
  if (referenceValue > MAX_U64) return reject("reference");
  const nextReferenceNotional = d.referenceNotional + referenceValue;
  if (nextReferenceNotional > MAX_U64) return reject("reference");
  return {
    ok: true,
    state: [
      d.raw[0],
      d.side,
      d.raw[2],
      d.raw[3],
      String(d.filled + qty),
      String(nextGross),
      String(nextFees),
      String(nextReferenceNotional),
      d.raw[8],
      "false",
    ],
  };
}

export function cancelOrder(state) {
  const d = decodeState(state);
  const reject = reason => ({ok: false, state: [...state], reason});
  if (d.side !== "BUY" && d.side !== "SELL") return reject("side");
  if (d.cancelled) return reject("cancelled");
  if (d.filled >= d.orderQty) return reject("filled");
  return {ok: true, state: [...d.raw.slice(0, 9), "true"]};
}

export function remainingOrder(state) {
  const d = decodeState(state);
  if (d.filled > d.orderQty) throw new RangeError("filled exceeds order quantity");
  return d.cancelled ? 0n : d.orderQty - d.filled;
}

export function statusOrder(state) {
  const d = decodeState(state);
  if (d.filled > d.orderQty) throw new RangeError("filled exceeds order quantity");
  if (d.cancelled) return "CANCELLED";
  if (d.filled === d.orderQty) return "FILLED";
  return "ACTIVE";
}

export function slippageOrder(state) {
  const d = decodeState(state);
  if (d.side !== "BUY" && d.side !== "SELL") throw new TypeError("expected BUY or SELL side");
  return d.side === "BUY"
    ? d.grossTotal - d.referenceNotional
    : d.referenceNotional - d.grossTotal;
}

export function replayOrder(initial, actions) {
  tuple(initial, 10);
  if (!Array.isArray(actions)) throw new TypeError("expected action array");
  let state = [...initial];
  for (const [index, action] of actions.entries()) {
    if (!Array.isArray(action)) throw new TypeError("expected action tuple");
    let result;
    if (action[0] === "FILL" && action.length === 2) result = stepOrder(state, action[1]);
    else if (action[0] === "CANCEL" && action.length === 1) result = cancelOrder(state);
    else throw new TypeError("expected FILL or CANCEL action");
    if (!result.ok) return {...result, index};
    state = result.state;
  }
  return {ok: true, state};
}
