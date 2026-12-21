// Execution accounting reference: order-quantity conservation, fee accumulation
// and slippage against a reference price. External amounts are canonical strings.
const MAX_U64 = (1n << 64n) - 1n;

function uint(s) {
  if (typeof s !== "string" || s.length > 20 || !/^(0|[1-9][0-9]*)$/.test(s))
    throw new TypeError("expected canonical unsigned decimal string");
  const n = BigInt(s);
  if (n > MAX_U64) throw new RangeError("outside uint64");
  return n;
}

function tuple(row, size) {
  if (!Array.isArray(row) || row.length !== size)
    throw new TypeError("unexpected tuple length");
  return Array.from(row);
}

export function stepExec(state, fill) {
  const decodedState = tuple(state, 7);
  const [orderQtyText, side, referencePriceText, filledText, grossText, feesText, referenceNotionalText] = decodedState;
  const orderQty = uint(orderQtyText);
  const referencePrice = uint(referencePriceText);
  const filled = uint(filledText);
  const grossTotal = uint(grossText);
  const feesTotal = uint(feesText);
  const referenceNotional = uint(referenceNotionalText);
  const [qtyText, grossTextFill, feeText] = tuple(fill, 3);
  const [qty, gross, fee] = [qtyText, grossTextFill, feeText].map(uint);
  const reject = reason => ({ok: false, state: [...state], reason});
  if (side !== "BUY" && side !== "SELL") return reject("side");
  if (!qty || !gross) return reject("zero");
  if (filled > orderQty) return reject("state");
  if (qty > orderQty - filled) return reject("overfill");
  const referenceValue = referencePrice * qty;
  if (referenceValue > MAX_U64) return reject("reference");
  const nextGross = grossTotal + gross;
  if (nextGross > MAX_U64) return reject("gross");
  const nextFees = feesTotal + fee;
  if (nextFees > MAX_U64) return reject("fees");
  const nextReferenceNotional = referenceNotional + referenceValue;
  if (nextReferenceNotional > MAX_U64) return reject("reference");
  return {
    ok: true,
    state: [
      orderQtyText,
      side,
      referencePriceText,
      String(filled + qty),
      String(nextGross),
      String(nextFees),
      String(nextReferenceNotional),
    ],
  };
}

export function remainingExec(state) {
  const decoded = tuple(state, 7);
  const orderQty = uint(decoded[0]);
  const filled = uint(decoded[3]);
  if (filled > orderQty) throw new RangeError("filled exceeds order quantity");
  return orderQty - filled;
}

export function slippageExec(state) {
  const decoded = tuple(state, 7);
  const side = decoded[1];
  const gross = uint(decoded[4]);
  const referenceNotional = uint(decoded[6]);
  if (side === "BUY") return gross - referenceNotional;
  if (side === "SELL") return referenceNotional - gross;
  throw new TypeError("expected BUY or SELL side");
}

export function replayExec(initial, fills) {
  tuple(initial, 7);
  if (!Array.isArray(fills)) throw new TypeError("expected fill array");
  let state = [...initial];
  for (const [index, fill] of fills.entries()) {
    const result = stepExec(state, fill);
    if (!result.ok) return {...result, index};
    state = result.state;
  }
  return {ok: true, state};
}
