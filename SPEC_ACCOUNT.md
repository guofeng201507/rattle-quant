# Offline order amendments and account model v0.1

This contract extends the offline order lifecycle ([SPEC_ORDER.md](SPEC_ORDER.md)) with cancel-replace amendments, a multi-order account with an aggregate gross-notional cap and a minimal settlement snapshot. The mathematical model is in [rattle/account/specs/Lib.antt](rattle/account/specs/Lib.antt), the machine-checked theorems are in [rattle/account/proofs/Amend.antt](rattle/account/proofs/Amend.antt) and [rattle/account/proofs/Account.antt](rattle/account/proofs/Account.antt), and the JavaScript reference is [account-ledger.mjs](account-ledger.mjs) checked by [account-checks.mjs](account-checks.mjs).

## Amendment (cancel-replace)

An amendment is `[newQty, newLimitPrice, newReferencePrice, newMaxNotional]` over canonical unsigned decimal strings. It replaces an active order's target quantity, limit price, reference price and per-order gross cap while keeping every already executed field:

- `orderQty` becomes `newQty`;
- `limitPrice` becomes `newLimitPrice`;
- `referencePrice` becomes `newReferencePrice`;
- `maxNotional` becomes `newMaxNotional`;
- `buy`, `filledQty`, `gross`, `fees`, `referenceNotional` and `cancelled` stay unchanged.

An amendment is accepted only when the order is a valid `BUY` or `SELL`, is not cancelled, has `filledQty <= orderQty` and leaves positive open quantity (`filledQty < newQty`), and the new cap still covers already executed gross (`gross <= newMaxNotional`). Otherwise it is rejected and the state is unchanged. An amendment cannot change the side, revive a cancelled order or reduce the quantity below the filled quantity. Future fills are checked against the amended quantity, limit price and cap.

The AnTT model proves 16 amendment properties: preservation of fills, gross, fees, reference notional, side and cancelled state; exact replacement of the four amended fields; remaining and open remaining quantity formulas; positive remaining quantity; the post-amendment risk limit; and extraction of the uncancelled and positive-open preconditions.

## Multi-order account

An `AccountState` contains `orders : List OrderState` and `max_account_gross`. `OrderAt orders index order` identifies the order at a zero-based index. `AccountAccepted s idx o f` requires:

1. `OrderAt s.orders idx o`;
2. the single-order fill acceptance `Accepted o f` from [SPEC_ORDER.md](SPEC_ORDER.md);
3. aggregate risk after the fill: `totalGross s.orders + f.gross <= s.max_account_gross`.

`accountAfter` replaces only the selected index with `orderAfter o f`; every other order and the account cap stay unchanged. `accountAmendAfter` and `accountCancelAfter` apply the amendment/cancellation at an index. The account cap is a gross-notional cap only, evaluated on the matcher's aggregate of order `gross` fields; fees and reference notional are tracked separately.

The JavaScript reference adds `accountGross`, `stepAccount`, `amendAccountOrder`, `cancelAccountOrder` and `replayAccount`. Its synthetic checks cover 8 amendment fixtures, 432 amendment small-domain cases, 36 account cap/other-order cases, aggregate settlement, replay rejection, malformed account input and action tuples. Status: `passed` for those synthetic checks.

## Settlement snapshot

`settle` derives a minimal `Settlement` record from the order list: total `filled_qty`, `gross`, `fees` and `reference_notional`. The JavaScript reference exposes the same totals as `accountSettlement`. This is a read-only summary only: cash and inventory posting, margin, financing, buying power, tax and exchange clearing are not modeled.

## Machine-checked account properties

The `//rattle/account:account_ledger` proof target checks 48 theorem declarations (16 in `Amend.antt`, 32 in `Account.antt`), including:

- per-field replacement lemmas for index replacement of gross, fees, filled quantity and reference notional;
- exact updates of all four account totals after an accepted fill;
- preservation of the aggregate gross cap after an accepted fill and of the cap field itself;
- non-interference with other orders at a different index;
- preservation of account totals across amendments and cancellation, cancellation closing open remaining quantity, and exact settlement total updates after a fill.

## Scope and limits

The model is proof-only on the AnTT side; there is no compiled Rattle runtime or harness for this crate. It does not prove fills are realistic, fees are correct, amendments reflect an exchange acknowledgement, or a strategy is profitable. Order matching, routing, multi-account or position-level (asset/currency) risk, borrowing, buying power, cash/inventory settlement, revisions to historical fills and cross-currency conversion remain outside the proof boundary. Wire decoding and the JavaScript reference are not machine-checked.
