import {stepCost, replayCost} from "./cost-ledger.mjs";

export function checkCost(rows) {
  const expect = (condition, context) => {
    if (!condition) throw new Error(JSON.stringify(context));
  };
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

  for (const [state, fill, ok, expected] of rows) {
    const result = stepCost(state, fill);
    expect(result.ok === ok && same(result.state, expected), {state, fill, result});
  }

  const start = ["0","1000","0","0","0"];
  const fills = rows.slice(0, 3).map(row => row[1]);
  expect(same(replayCost(start, fills), {ok:true, state:["3","1144","0","0","144"]}), "round trip");
  const stopped = replayCost(start, [fills[0], ...fills]);
  expect(stopped.index === 1 && same(stopped.state, ["1","497","2","503","0"]), "first rejection");

  let malformed = 0;
  for (const bad of ["", "01", "-1", "1.0", "18446744073709551616", "+1", 1, null]) {
    for (const index of [1, 2, 3]) {
      const fill = ["1","BUY","1","1","0"];
      const state = [...start];
      if (index === 1) fill[2] = bad;
      else state[index] = bad;
      let threw = false;
      try { stepCost(state, fill); }
      catch (e) { threw = e instanceof TypeError || e instanceof RangeError; }
      expect(threw, {bad, index});
      malformed++;
    }
  }
  for (const bad of ["", "-0", "01", "-01", "+1", "--1", "1.0", "170141183460469231731687303715884105728", 1, null]) {
    let threw = false;
    try { stepCost(["0","10","0","0",bad], ["1","BUY","1","1","0"]); }
    catch (e) { threw = e instanceof TypeError || e instanceof RangeError; }
    expect(threw, {bad, field: "realized"});
    malformed++;
  }

  // Independent conservation equations over a deliberately small domain.
  let cases = 0;
  for (const side of ["BUY","SELL"])
  for (let cash = 0; cash <= 4; ++cash)
  for (let units = 0; units <= 4; ++units)
  for (let cost = 0; cost <= 3; ++cost)
  for (let realized = -1; realized <= 1; ++realized)
  for (let qty = 0; qty <= 3; ++qty)
  for (let gross = 0; gross <= 3; ++gross)
  for (let fee = 0; fee <= 2; ++fee) {
    const before = ["0", String(cash), String(units), String(cost), String(realized)];
    const fill = ["1", side, String(qty), String(gross), String(fee)];
    const r = stepCost(before, fill);
    const buy = side === "BUY";
    const nextCash = buy ? cash - gross - fee : cash + gross - fee;
    const nextUnits = buy ? units + qty : units - qty;
    const removed = buy ? 0n : qty === units ? BigInt(cost) : units > 0
      ? (BigInt(cost) * BigInt(qty)) / BigInt(units) : 0n;
    const nextCost = buy ? BigInt(cost + gross + fee) : BigInt(cost) - removed;
    const nextRealized = buy ? BigInt(realized)
      : BigInt(realized) + BigInt(gross - fee) - removed;
    const valid = qty > 0 && gross > 0 && (buy
      ? gross + fee <= cash
      : qty <= units && nextCash >= 0 && nextCost >= 0n);
    const [n, c, u, k, z] = r.state.map(BigInt);
    expect(r.ok === valid && (valid
      ? n === 1n && c === BigInt(nextCash) && u === BigInt(nextUnits) &&
        k === nextCost && z === nextRealized
      : same(before, r.state)), {before, fill, r, valid});
    cases++;
  }
  return {costVectors: rows.length, costSmallDomain: cases, costMalformed: malformed};
}
