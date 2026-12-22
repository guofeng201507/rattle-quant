import {
  accountGross, accountSettlement, amendAccountOrder, amendOrder,
  cancelAccountOrder, replayAccount, stepAccount,
} from "./account-ledger.mjs";

export function checkAccount() {
  const expect = (condition, context) => {
    if (!condition) throw new Error(JSON.stringify(context));
  };
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

  const base = ["10","BUY","100","95","5","490","3","475","1000","false"];
  const amended = amendOrder(base, ["8","90","85","900"]);
  expect(amended.ok &&
    same(amended.state, ["8","BUY","90","85","5","490","3","475","900","false"]),
    {amended});

  let amendVectors = 0;
  for (const [state, amendment, ok, reason] of [
    [base, ["6","91","86","800"], true, null],
    [base, ["5","90","85","900"], false, "filled"],
    [base, ["4","90","85","900"], false, "filled"],
    [base, ["8","90","85","489"], false, "risk"],
    [["10","BUY","100","95","5","490","3","475","1000","true"], ["8","90","85","900"], false, "cancelled"],
    [["5","BUY","100","95","5","495","3","475","500","false"], ["6","90","85","900"], true, null],
    [["10","HOLD","100","95","0","0","0","0","1000","false"], ["8","90","85","900"], false, "side"],
    [["5","BUY","100","95","6","0","0","0","1000","false"], ["8","90","85","900"], false, "state"],
  ]) {
    const result = amendOrder(state, amendment);
    expect(result.ok === ok && (ok || result.reason === reason), {state, amendment, result});
    if (ok) {
      expect(result.state[0] === amendment[0] &&
        result.state[2] === amendment[1] &&
        result.state[3] === amendment[2] &&
        result.state[8] === amendment[3] &&
        result.state[4] === state[4] &&
        result.state[5] === state[5] &&
        result.state[6] === state[6] &&
        result.state[7] === state[7] &&
        result.state[9] === "false",
        {state, amendment, result});
    }
    amendVectors++;
  }

  let amendDomain = 0;
  for (const side of ["BUY","SELL"])
  for (const cancelledText of ["false","true"])
  for (let orderQty = 0; orderQty <= 2; ++orderQty)
  for (let filled = 0; filled <= 2; ++filled)
  for (let gross = 0; gross <= 1; ++gross)
  for (let newQty = 0; newQty <= 2; ++newQty)
  for (let newMax = 0; newMax <= 1; ++newMax) {
    const state = [
      String(orderQty), side, "100", "95", String(filled),
      String(gross), "0", "0", "1000", cancelledText,
    ];
    const amendment = [String(newQty), "90", "85", String(newMax)];
    const result = amendOrder(state, amendment);
    const valid = cancelledText === "false" && filled <= orderQty &&
      filled < newQty && gross <= newMax;
    const expected = valid
      ? [String(newQty), side, "90", "85", String(filled), String(gross), "0", "0", String(newMax), "false"]
      : state;
    expect(result.ok === valid && same(result.state, expected),
      {state, amendment, result, valid});
    amendDomain++;
  }

  const orderA = ["10","BUY","100","95","0","0","0","0","1000","false"];
  const orderB = ["10","SELL","100","95","0","0","0","0","1000","false"];
  const account = {orders: [orderA, orderB], maxAccountGross: "200"};
  expect(accountGross(account) === 0n, {gross: accountGross(account)});
  const first = stepAccount(account, 0, ["2","190","1"]);
  expect(first.ok && accountGross(first.account) === 190n, {first});
  const overCap = stepAccount(first.account, 1, ["1","100","0"]);
  expect(!overCap.ok && overCap.reason === "account-risk" &&
    accountGross(overCap.account) === 190n, {overCap});
  expect(same(overCap.account.orders[1], orderB), {overCap});
  const badIndex = stepAccount(account, 2, ["1","95","0"]);
  expect(!badIndex.ok && badIndex.reason === "index", {badIndex});

  const amendedAccount = amendAccountOrder(first.account, 0, ["5","96","94","500"]);
  expect(amendedAccount.ok &&
    amendedAccount.account.orders[0][0] === "5" &&
    accountGross(amendedAccount.account) === 190n, {amendedAccount});
  const cancelledAccount = cancelAccountOrder(amendedAccount.account, 0);
  expect(cancelledAccount.ok &&
    cancelledAccount.account.orders[0][9] === "true" &&
    accountGross(cancelledAccount.account) === 190n, {cancelledAccount});

  const settlement = accountSettlement(cancelledAccount.account);
  expect(settlement.filled === 2n && settlement.gross === 190n &&
    settlement.fees === 1n && settlement.referenceNotional === 190n &&
    settlement.maxAccountGross === 200n, {settlement});

  const replayed = replayAccount(account, [
    ["FILL", 0, ["2","190","1"]],
    ["AMEND", 0, ["5","96","94","500"]],
    ["CANCEL", 0],
  ]);
  expect(replayed.ok &&
    same(replayed.account.orders[0], ["5","BUY","96","94","2","190","1","190","500","true"]) &&
    same(replayed.account.orders[1], orderB), {replayed});
  const stopped = replayAccount(account, [
    ["FILL", 0, ["2","190","1"]],
    ["FILL", 1, ["1","100","0"]],
  ]);
  expect(!stopped.ok && stopped.index === 1 && stopped.reason === "account-risk", {stopped});

  let accountDomain = 0;
  for (let cap = 0; cap <= 2; ++cap)
  for (let grossA = 0; grossA <= 1; ++grossA)
  for (let grossB = 0; grossB <= 1; ++grossB)
  for (let fillGross = 0; fillGross <= 2; ++fillGross) {
    const ia = [
      "5","BUY","10","9","0",String(grossA),"0","0","10","false",
    ];
    const ib = [
      "5","SELL","10","9","0",String(grossB),"0","0","10","false",
    ];
    const acct = {orders: [ia, ib], maxAccountGross: String(cap)};
    const fill = [fillGross > 0 ? "1" : "0", String(fillGross), "0"];
    const result = stepAccount(acct, 0, fill);
    const orderValid = fillGross > 0 && grossA + fillGross <= 10;
    const totalAfter = grossA + grossB + fillGross;
    const valid = orderValid && totalAfter <= cap;
    expect(result.ok === valid, {acct, fill, result, valid});
    if (valid) {
      expect(accountGross(result.account) === BigInt(totalAfter), {acct, fill, result});
      expect(same(result.account.orders[1], ib), {acct, fill, result});
    }
    accountDomain++;
  }

  for (const bad of [null, {}, {orders: "no", maxAccountGross: "1"},
    {orders: [orderA], maxAccountGross: "01"}]) {
    let threw = false;
    try { accountGross(bad); } catch (e) { threw = e instanceof TypeError || e instanceof RangeError; }
    expect(threw, {bad});
  }
  for (const bad of [["1","2","3"], ["1","2","3","4","5"], ["x","1","1","1"]]) {
    let threw = false;
    try { amendOrder(base, bad); } catch (e) { threw = e instanceof TypeError || e instanceof RangeError; }
    expect(threw, {bad});
  }
  let threwIndex = false;
  try { stepAccount(account, -1, ["1","100","0"]); }
  catch (e) { threwIndex = e instanceof TypeError; }
  expect(threwIndex, "negative index");

  return {
    accountAmendVectors: amendVectors,
    accountAmendDomain: amendDomain,
    accountDomain,
  };
}
