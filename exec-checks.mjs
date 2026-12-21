import {stepExec, remainingExec, slippageExec, replayExec} from "./exec-ledger.mjs";

export function checkExec(rows) {
  const expect = (condition, context) => {
    if (!condition) throw new Error(JSON.stringify(context));
  };
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

  for (const [state, fill, ok, expected] of rows) {
    const result = stepExec(state, fill);
    expect(result.ok === ok && same(result.state, expected), {state, fill, result});
  }

  const start = ["10","BUY","100","0","0","0","0"];
  const fills = [
    ["4","410","2"],
    ["6","580","3"],
  ];
  const replayed = replayExec(start, fills);
  expect(same(replayed, {ok:true, state:["10","BUY","100","10","990","5","1000"]}), "replay");
  expect(remainingExec(replayed.state) === 0n, "remaining");
  expect(slippageExec(replayed.state) === -10n, "slippage buy");
  const stopped = replayExec(start, [["0","1","0"], ...fills]);
  expect(stopped.ok === false && stopped.index === 0 && same(stopped.state, start), "first rejection");

  let malformed = 0;
  for (const bad of ["", "01", "-1", "1.0", "18446744073709551616", "+1", 1, null]) {
    for (const index of [0, 2, 3, 4, 5, 6]) {
      const state = [...start];
      state[index] = bad;
      let threw = false;
      try { stepExec(state, fills[0]); }
      catch (e) { threw = e instanceof TypeError || e instanceof RangeError; }
      expect(threw, {bad, index: "state", value: bad});
      malformed++;
    }
    for (const index of [0, 1, 2]) {
      const fill = ["1","1","0"];
      fill[index] = bad;
      let threw = false;
      try { stepExec(start, fill); }
      catch (e) { threw = e instanceof TypeError || e instanceof RangeError; }
      expect(threw, {bad, index: "fill", value: bad});
      malformed++;
    }
  }

  let cases = 0;
  for (const side of ["BUY","SELL"])
  for (let orderQty = 0; orderQty <= 3; ++orderQty)
  for (let referencePrice = 0; referencePrice <= 2; ++referencePrice)
  for (let filled = 0; filled <= 3; ++filled)
  for (let grossTotal = 0; grossTotal <= 1; ++grossTotal)
  for (let feesTotal = 0; feesTotal <= 1; ++feesTotal)
  for (let referenceNotional = 0; referenceNotional <= 1; ++referenceNotional)
  for (let qty = 0; qty <= 2; ++qty)
  for (let gross = 0; gross <= 2; ++gross)
  for (let fee = 0; fee <= 1; ++fee) {
    const state = [
      String(orderQty), side, String(referencePrice), String(filled),
      String(grossTotal), String(feesTotal), String(referenceNotional),
    ];
    const fill = [String(qty), String(gross), String(fee)];
    const result = stepExec(state, fill);
    const valid = qty > 0 && gross > 0 && filled <= orderQty && filled + qty <= orderQty;
    const nextFilled = filled + qty;
    const nextGross = grossTotal + gross;
    const nextFees = feesTotal + fee;
    const nextReferenceNotional = referenceNotional + referencePrice * qty;
    const expected = [
      String(orderQty), side, String(referencePrice), String(nextFilled),
      String(nextGross), String(nextFees), String(nextReferenceNotional),
    ];
    expect(result.ok === valid && same(result.state, valid ? expected : state), {state, fill, result, valid});
    if (valid) {
      expect(BigInt(expected[3]) + remainingExec(expected) === BigInt(orderQty), {state, fill, expected});
      const slippage = slippageExec(expected);
      const wanted = side === "BUY"
        ? BigInt(nextGross) - BigInt(nextReferenceNotional)
        : BigInt(nextReferenceNotional) - BigInt(nextGross);
      expect(slippage === wanted, {state, fill, expected, slippage});
    }
    cases++;
  }
  return {execVectors: rows.length, execSmallDomain: cases, execMalformed: malformed};
}
