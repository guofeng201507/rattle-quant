// Offline account reference: cancel-replace amendments, multi-order gross
// notional cap and a minimal settlement snapshot. External amounts remain
// canonical unsigned decimal strings; account state is an object.
import {cancelOrder, decodeOrderState, stepOrder} from "./order-ledger.mjs";

function uint(s) {
  if (typeof s !== "string" || s.length > 20 || !/^(0|[1-9][0-9]*)$/.test(s))
    throw new TypeError("expected canonical unsigned decimal string");
  const n = BigInt(s);
  if (n >= (1n << 64n)) throw new RangeError("outside uint64");
  return n;
}

function tuple(row, size) {
  if (!Array.isArray(row) || row.length !== size)
    throw new TypeError("unexpected tuple length");
  return Array.from(row);
}

function decodeAmendment(amendment) {
  const [newQtyText, newLimitText, newReferenceText, newMaxText] =
    tuple(amendment, 4);
  return {
    newQty: uint(newQtyText),
    newLimitPrice: uint(newLimitText),
    newReferencePrice: uint(newReferenceText),
    newMaxNotional: uint(newMaxText),
  };
}

function decodeAccount(account) {
  if (!account || typeof account !== "object" || Array.isArray(account))
    throw new TypeError("account must be an object");
  if (!Array.isArray(account.orders))
    throw new TypeError("account.orders must be an array");
  const orders = account.orders.map(order => decodeOrderState(order));
  const maxAccountGross = uint(account.maxAccountGross);
  return {orders, maxAccountGross, rawOrders: account.orders};
}

function replaceAt(orders, index, next) {
  return orders.map((order, i) => (i === index ? next : [...order]));
}

function accountTotalGross(decodedOrders) {
  return decodedOrders.reduce((sum, order) => sum + order.grossTotal, 0n);
}

export function amendOrder(state, amendment) {
  const d = decodeOrderState(state);
  const a = decodeAmendment(amendment);
  const reject = reason => ({ok: false, state: [...state], reason});
  if (d.side !== "BUY" && d.side !== "SELL") return reject("side");
  if (d.cancelled) return reject("cancelled");
  if (d.filled > d.orderQty) return reject("state");
  if (a.newQty <= d.filled) return reject("filled");
  if (d.grossTotal > a.newMaxNotional) return reject("risk");
  return {
    ok: true,
    state: [
      String(a.newQty),
      d.side,
      String(a.newLimitPrice),
      String(a.newReferencePrice),
      d.raw[4],
      d.raw[5],
      d.raw[6],
      d.raw[7],
      String(a.newMaxNotional),
      "false",
    ],
  };
}

export function accountGross(account) {
  return accountTotalGross(decodeAccount(account).orders);
}

export function stepAccount(account, index, fill) {
  const d = decodeAccount(account);
  const reject = reason => ({
    ok: false,
    account: {orders: d.rawOrders.map(order => [...order]), maxAccountGross: account.maxAccountGross},
    reason,
  });
  if (!Number.isSafeInteger(index) || index < 0)
    throw new TypeError("index must be a non-negative integer");
  if (index >= d.orders.length) return reject("index");
  const result = stepOrder(d.rawOrders[index], fill);
  if (!result.ok) return reject(result.reason);
  const updated = decodeOrderState(result.state);
  const totalAfter = accountTotalGross(d.orders) - d.orders[index].grossTotal + updated.grossTotal;
  if (totalAfter > d.maxAccountGross) return reject("account-risk");
  return {
    ok: true,
    account: {
      orders: replaceAt(d.rawOrders, index, result.state),
      maxAccountGross: account.maxAccountGross,
    },
  };
}

export function amendAccountOrder(account, index, amendment) {
  const d = decodeAccount(account);
  if (!Number.isSafeInteger(index) || index < 0)
    throw new TypeError("index must be a non-negative integer");
  if (index >= d.orders.length)
    return {ok: false, account: {orders: d.rawOrders.map(order => [...order]), maxAccountGross: account.maxAccountGross}, reason: "index"};
  const result = amendOrder(d.rawOrders[index], amendment);
  if (!result.ok)
    return {ok: false, account: {orders: d.rawOrders.map(order => [...order]), maxAccountGross: account.maxAccountGross}, reason: result.reason};
  return {
    ok: true,
    account: {
      orders: replaceAt(d.rawOrders, index, result.state),
      maxAccountGross: account.maxAccountGross,
    },
  };
}

export function cancelAccountOrder(account, index) {
  const d = decodeAccount(account);
  if (!Number.isSafeInteger(index) || index < 0)
    throw new TypeError("index must be a non-negative integer");
  if (index >= d.orders.length)
    return {ok: false, account: {orders: d.rawOrders.map(order => [...order]), maxAccountGross: account.maxAccountGross}, reason: "index"};
  const result = cancelOrder(d.rawOrders[index]);
  if (!result.ok)
    return {ok: false, account: {orders: d.rawOrders.map(order => [...order]), maxAccountGross: account.maxAccountGross}, reason: result.reason};
  return {
    ok: true,
    account: {
      orders: replaceAt(d.rawOrders, index, result.state),
      maxAccountGross: account.maxAccountGross,
    },
  };
}

export function accountSettlement(account) {
  const d = decodeAccount(account);
  return {
    filled: d.orders.reduce((sum, order) => sum + order.filled, 0n),
    gross: accountTotalGross(d.orders),
    fees: d.orders.reduce((sum, order) => sum + order.feesTotal, 0n),
    referenceNotional: d.orders.reduce((sum, order) => sum + order.referenceNotional, 0n),
    maxAccountGross: d.maxAccountGross,
  };
}

export function replayAccount(initial, actions) {
  decodeAccount(initial);
  if (!Array.isArray(actions)) throw new TypeError("expected action array");
  let account = {
    orders: initial.orders.map(order => [...order]),
    maxAccountGross: initial.maxAccountGross,
  };
  for (const [actionIndex, action] of actions.entries()) {
    if (!Array.isArray(action)) throw new TypeError("expected action tuple");
    let result;
    if (action[0] === "FILL" && action.length === 3)
      result = stepAccount(account, action[1], action[2]);
    else if (action[0] === "AMEND" && action.length === 3)
      result = amendAccountOrder(account, action[1], action[2]);
    else if (action[0] === "CANCEL" && action.length === 2)
      result = cancelAccountOrder(account, action[1]);
    else throw new TypeError("expected FILL, AMEND or CANCEL action");
    if (!result.ok) return {...result, index: actionIndex};
    account = result.account;
  }
  return {ok: true, account};
}
