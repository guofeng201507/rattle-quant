# Offline order lifecycle v0.1

This contract extends the execution accounting model with limit-price checks, partial fills, cancellation and a maximum gross notional per order. All amounts are integer quote ticks and base quantities are integer lots. Orders and fills are offline inputs; order generation, matching, routing and fee calculation are outside this contract.

## State and inputs

State is `[orderQty, side, limitPrice, referencePrice, filledQty, gross, fees, referenceNotional, maxNotional, cancelled]`:

- `orderQty`, `limitPrice`, `referencePrice`, `filledQty`, `gross`, `fees`, `referenceNotional`, `maxNotional`: unsigned 64-bit integers.
- `side`: `BUY` or `SELL`.
- `cancelled`: `true` or `false`.

`remaining` is `orderQty - filledQty`; `openRemaining` is zero when cancelled and `remaining` otherwise. Status is `CANCELLED` when cancelled, `FILLED` when `filledQty == orderQty`, and `ACTIVE` otherwise.

A fill is `[qty, gross, fee]`: all unsigned 64-bit integers.

## Fill acceptance

Reject malformed inputs before applying a transition. Evaluate arithmetic in mathematical integers and check bounds before narrowing. Require:

- `side` is `BUY` or `SELL`;
- `cancelled` is `false`;
- `0 < qty` and `0 < gross`;
- `filledQty <= orderQty` and `filledQty + qty <= orderQty` (partial fills allowed, no overfill);
- `limitPrice * qty < 2^64`;
- for `BUY`: `gross <= limitPrice * qty`;
- for `SELL`: `limitPrice * qty <= gross`;
- `gross + fill.gross < 2^64` and `gross + fill.gross <= maxNotional` (risk limit);
- `fees + fill.fee < 2^64`;
- `referencePrice * qty < 2^64`;
- `referenceNotional + referencePrice * qty < 2^64`.

On rejection, preserve the entire state.

## Fill transitions

| Field | Value after an accepted fill |
| --- | --- |
| `orderQty`, `side`, `limitPrice`, `referencePrice`, `maxNotional`, `cancelled` | unchanged |
| `filledQty` | `filledQty + qty` |
| `gross` | `gross + fill.gross` |
| `fees` | `fees + fill.fee` |
| `referenceNotional` | `referenceNotional + referencePrice * qty` |

The fill price is not stored separately; the limit check compares the fill's gross notional against `limitPrice * qty` with integer arithmetic. A buy may fill at or below the limit; a sell may fill at or above the limit.

## Cancellation

Cancellation requires an uncancelled order with `filledQty < orderQty`. On acceptance, set `cancelled` to `true` and keep every other field unchanged. A fully filled order, an already cancelled order, or an invalid side is rejected with the state unchanged. Once cancelled, no further fills are accepted.

## Conservation and slippage

For an accepted fill, `filledQty + remaining = orderQty` and `remaining` decreases by exactly `qty`. The cumulative `gross` never exceeds `maxNotional`. Slippage is reported as in execution accounting v0.1: `gross - referenceNotional` for a buy and `referenceNotional - gross` for a sell over mathematical integers, with positive values worse than the reference price.

Out of scope for v0.1: order placement or matching, amendments, multiple orders, position-level or account-level risk, and cash or inventory settlement. The `maxNotional` field is a per-order gross notional cap only. Cancel-replace amendments, multi-order account gross risk and a minimal settlement summary are specified separately in [SPEC_ACCOUNT.md](SPEC_ACCOUNT.md).
