# Cross-module composition v0.1

This contract connects the offline order lifecycle ([SPEC_ORDER.md](SPEC_ORDER.md)), execution accounting ([SPEC_EXEC.md](SPEC_EXEC.md)) and the spot cost ledger ([SPEC_COST.md](SPEC_COST.md)). The mathematical model is in [rattle/compose/specs/Lib.antt](rattle/compose/specs/Lib.antt) and the machine-checked theorems are in [rattle/compose/proofs/Refinement.antt](rattle/compose/proofs/Refinement.antt).

## Order-to-execution refinement

Execution accounting is the projection of an order state that omits `limit_price`, `max_notional` and `cancelled`:

- `toExecState : OrderState → ExecState`
- `toExecFill : OrderFill → ExecFill`

The projection is a refinement: every accepted order fill is also an accepted execution-accounting fill, and the step transition commutes with the projection. The same holds for an accepted fill list and its fold. Consequently, replay acceptance and exact state updates established for orders remain valid in execution accounting.

## Combined order and cost-ledger state

A `CombinedState` pairs an `OrderState` with a `LedgerState`. For an order fill `f`, the derived ledger fill is:

```
{ seq = ledger.last + 1, buy = order.buy, qty = f.qty, gross = f.gross, fee = f.fee }
```

`CombinedAccepted s f` requires both the order fill to be accepted and the derived ledger fill to be accepted. `combinedAfter` applies both transitions. `CombinedFold`, `CombinedAllAccepted` and `ledgerFills` lift replay over a fill list, with ledger sequence numbers derived along the fold.

## Machine-checked properties

The `//rattle/compose:composition` proof target checks 19 theorems:

- Order-to-execution refinement: single-fill acceptance, step commutation, fold projection and replay refinement.
- Combined projections: acceptance and replay imply the component order and ledger acceptances; order and ledger folds project to their component folds.
- Combined replay accounting: each accepted fill advances `ledger.last` by one; an accepted sequence ends at `initial.last + length fs`; order `filled_qty` advances by the sum of fill quantities; filled quantity plus remaining equals order quantity from a valid baseline; and cumulative gross stays within the order's `max_notional`.
- Cancellation: cancelling a combined order closes `open_remaining` and leaves the ledger unchanged.

## Scope and limits

The combined model still represents one already-executed offline order and one spot ledger. It does not prove that fills are realistic, that fees are quoted correctly, or that a strategy is profitable. Wire decoding, harnesses, order matching, amendments, multiple orders, account-level risk and settlement remain outside the proof boundary.
