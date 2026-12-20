import {step, replay} from "./ledger.mjs";

export function check(rows) {
  function expect(condition, context) {
    if (!condition) throw new Error(JSON.stringify(context));
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const [state, fill, ok, expected] of rows) {
    const result = step(state, fill);
    expect(result.ok === ok && same(result.state, expected), {state, fill, result});
  }
  const start = ["0","1000","0"];
  const fills = rows.slice(0, 3).map(row => row[1]);
  expect(same(replay(start, fills), {ok:true, state:["3","1144","0"]}), "round trip");
  const stopped = replay(start, [fills[0], ...fills]);
  expect(stopped.index === 1 && same(stopped.state, ["1","497","2"]), "first rejection");
  for (const bad of ["", "01", "-1", "1.0", "18446744073709551616", 1, null]) {
    let threw = false;
    try { step(start, ["1","BUY",bad,"1","0"]); }
    catch (e) { threw = e instanceof TypeError || e instanceof RangeError; }
    expect(threw, {bad});
  }

  // Independent conservation equations over a deliberately small domain.
  let cases = 0;
  for (const side of ["BUY","SELL"])
  for (let cash = 0; cash <= 6; ++cash)
  for (let inventory = 0; inventory <= 6; ++inventory)
  for (let qty = 0; qty <= 4; ++qty)
  for (let gross = 0; gross <= 4; ++gross)
  for (let fee = 0; fee <= 2; ++fee) {
    const before = ["0",String(cash),String(inventory)];
    const fill = ["1",side,String(qty),String(gross),String(fee)];
    const r = step(before, fill);
    const buy = side === "BUY";
    const valid = qty > 0 && gross > 0 && (buy
      ? cash >= gross + fee : inventory >= qty && cash + gross >= fee);
    const [n,c,q] = r.state.map(Number);
    expect(r.ok === valid && (valid ? n === 1 && (buy
      ? c + gross + fee === cash && q === inventory + qty
      : c + fee === cash + gross && q + qty === inventory)
      : same(before, r.state)), {before, fill, r});
    cases++;
  }
  return {vectors:rows.length, smallDomain:cases, malformed:7};
}
