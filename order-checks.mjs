import {stepOrder, cancelOrder, remainingOrder, statusOrder, slippageOrder, replayOrder}
  from "./order-ledger.mjs";

const MAX_U64 = (1n << 64n) - 1n;

export function checkOrder(vectors) {
  const expect = (condition, context) => {
    if (!condition) throw new Error(JSON.stringify(context));
  };
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

  const {fills, cancels} = vectors;
  for (const [state, fill, ok, expected] of fills) {
    const result = stepOrder(state, fill);
    expect(result.ok === ok && same(result.state, expected), {state, fill, result});
  }
  for (const [state, ok, expected] of cancels) {
    const result = cancelOrder(state);
    expect(result.ok === ok && same(result.state, expected), {state, result});
  }

  const start = ["10","BUY","100","95","0","0","0","0","1000","false"];
  const actions = [
    ["FILL", ["2","190","1"]],
    ["FILL", ["3","300","2"]],
    ["CANCEL"],
  ];
  const replayed = replayOrder(start, actions);
  expect(replayed.ok &&
    same(replayed.state, ["10","BUY","100","95","5","490","3","475","1000","true"]), "replay");
  expect(remainingOrder(replayed.state) === 0n, "remaining cancelled");
  expect(statusOrder(replayed.state) === "CANCELLED", "status cancelled");
  expect(slippageOrder(replayed.state) === 15n, "slippage buy");

  const partial = replayOrder(start, [actions[0]]);
  expect(partial.ok && statusOrder(partial.state) === "ACTIVE" &&
    remainingOrder(partial.state) === 8n, "partial active");
  expect(statusOrder(["5","BUY","100","90","5","485","3","450","500","false"]) === "FILLED",
    "status filled");
  expect(slippageOrder(["10","SELL","100","96","3","315","2","288","1000","false"]) === -27n,
    "slippage sell");

  const stopped = replayOrder(start, [actions[0], ["CANCEL"], ["FILL", ["1","100","0"]]]);
  expect(stopped.ok === false && stopped.index === 2 &&
    same(stopped.state, ["10","BUY","100","95","2","190","1","190","1000","true"]),
    "fill after cancel");

  let malformed = 0;
  for (const bad of ["", "01", "-1", "1.0", "18446744073709551616", "+1", 1, null]) {
    for (const index of [0, 2, 3, 4, 5, 6, 7, 8]) {
      const state = [...start];
      state[index] = bad;
      let threw = false;
      try { stepOrder(state, actions[0][1]); }
      catch (e) { threw = e instanceof TypeError || e instanceof RangeError; }
      expect(threw, {bad, index: "state", value: bad});
      malformed++;
    }
    for (const index of [0, 1, 2]) {
      const fill = ["1","100","0"];
      fill[index] = bad;
      let threw = false;
      try { stepOrder(start, fill); }
      catch (e) { threw = e instanceof TypeError || e instanceof RangeError; }
      expect(threw, {bad, index: "fill", value: bad});
      malformed++;
    }
  }
  for (const bad of ["", "0", "1", "FALSE", "True", 1, null]) {
    let threw = false;
    try { stepOrder([...start.slice(0, 9), bad], actions[0][1]); }
    catch (e) { threw = e instanceof TypeError || e instanceof RangeError; }
    expect(threw, {bad, field: "cancelled"});
    malformed++;
  }

  let smallDomain = 0;
  for (const side of ["BUY","SELL"])
  for (const cancelledText of ["false","true"])
  for (let orderQty = 0; orderQty <= 2; ++orderQty)
  for (let limitPrice = 0; limitPrice <= 2; ++limitPrice)
  for (let referencePrice = 0; referencePrice <= 1; ++referencePrice)
  for (let filled = 0; filled <= 2; ++filled)
  for (let grossTotal = 0; grossTotal <= 1; ++grossTotal)
  for (let feesTotal = 0; feesTotal <= 1; ++feesTotal)
  for (let referenceNotional = 0; referenceNotional <= 1; ++referenceNotional)
  for (let maxNotional = 0; maxNotional <= 1; ++maxNotional)
  for (let qty = 0; qty <= 2; ++qty)
  for (let gross = 0; gross <= 2; ++gross)
  for (let fee = 0; fee <= 1; ++fee) {
    const state = [
      String(orderQty), side, String(limitPrice), String(referencePrice),
      String(filled), String(grossTotal), String(feesTotal),
      String(referenceNotional), String(maxNotional), cancelledText,
    ];
    const fill = [String(qty), String(gross), String(fee)];
    const result = stepOrder(state, fill);
    const buy = side === "BUY";
    const limitValue = BigInt(limitPrice) * BigInt(qty);
    const nextGross = BigInt(grossTotal) + BigInt(gross);
    const nextFees = BigInt(feesTotal) + BigInt(fee);
    const referenceValue = BigInt(referencePrice) * BigInt(qty);
    const nextReferenceNotional = BigInt(referenceNotional) + referenceValue;
    const valid = cancelledText === "false" && qty > 0 && gross > 0 &&
      filled <= orderQty && filled + qty <= orderQty &&
      limitValue <= MAX_U64 &&
      (buy ? BigInt(gross) <= limitValue : limitValue <= BigInt(gross)) &&
      nextGross <= MAX_U64 && nextGross <= BigInt(maxNotional) &&
      nextFees <= MAX_U64 && referenceValue <= MAX_U64 &&
      nextReferenceNotional <= MAX_U64;
    const expected = [
      String(orderQty), side, String(limitPrice), String(referencePrice),
      String(filled + qty), String(nextGross), String(nextFees),
      String(nextReferenceNotional), String(maxNotional), "false",
    ];
    expect(result.ok === valid && same(result.state, valid ? expected : state),
      {state, fill, result, valid});
    if (valid) {
      expect(BigInt(expected[4]) + remainingOrder(expected) === BigInt(orderQty),
        {state, fill, expected});
      expect(statusOrder(expected) === (filled + qty === orderQty ? "FILLED" : "ACTIVE"),
        {state, fill, expected});
    }
    smallDomain++;
  }

  let cancelDomain = 0;
  for (const side of ["BUY","SELL"])
  for (const cancelledText of ["false","true"])
  for (let orderQty = 0; orderQty <= 2; ++orderQty)
  for (let filled = 0; filled <= 2; ++filled) {
    const state = [
      String(orderQty), side, "100", "95", String(filled),
      "0", "0", "0", "1000", cancelledText,
    ];
    const result = cancelOrder(state);
    const valid = cancelledText === "false" && filled < orderQty;
    const expected = valid ? [...state.slice(0, 9), "true"] : state;
    expect(result.ok === valid && same(result.state, expected),
      {state, result, valid});
    cancelDomain++;
  }
  return {
    orderFillVectors: fills.length,
    orderCancelVectors: cancels.length,
    orderSmallDomain: smallDomain,
    orderCancelDomain: cancelDomain,
    orderMalformed: malformed,
  };
}
