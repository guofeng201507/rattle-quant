# Execution accounting v0.1

This contract adds offline order-execution accounting to the spot ledger: order-quantity conservation across fills, cumulative fees, and slippage relative to a reference price. All amounts are integer quote ticks and base quantities are integer lots. Fills are supplied as already executed reports; order generation, matching and fee calculation are outside this contract.

## State and inputs

State is `[orderQty, side, referencePrice, filledQty, gross, fees, referenceNotional]`:

- `orderQty`, `referencePrice`, `filledQty`, `gross`, `fees`, `referenceNotional`: unsigned 64-bit integers.
- `side`: `BUY` or `SELL`, fixed for the order. `referencePrice` is also fixed for the order.
- `filledQty` is the quantity already accumulated from accepted fills.
- `gross` is the cumulative gross notional of accepted fills.
- `fees` is the cumulative fee of accepted fills.
- `referenceNotional` is the cumulative `referencePrice * fill.qty` over accepted fills.

A fill is `[qty, gross, fee]`: all unsigned 64-bit integers. `gross` here is the fill's own gross notional.

## Acceptance

Reject malformed inputs before applying a transition. Evaluate arithmetic in mathematical integers and check bounds before narrowing. Require:

- `side` is `BUY` or `SELL`;
- `0 < qty` and `0 < gross`;
- `filledQty <= orderQty` and `filledQty + qty <= orderQty` (no overfill);
- `gross + fill.gross < 2^64`;
- `fees + fill.fee < 2^64`;
- `referencePrice * qty < 2^64`;
- `referenceNotional + referencePrice * qty < 2^64`.

On rejection, preserve the entire state. An unknown side is a domain rejection in the reference model; the typed Rattle prototype assumes the adapter has already validated the side and decoded numeric fields.

## Transitions

| Field | Value after an accepted fill |
| --- | --- |
| `orderQty`, `side`, `referencePrice` | unchanged |
| `filledQty` | `filledQty + qty` |
| `gross` | `gross + fill.gross` |
| `fees` | `fees + fill.fee` |
| `referenceNotional` | `referenceNotional + referencePrice * qty` |

The remaining open quantity is `orderQty - filledQty`. Since accepted fills never exceed the order quantity, the invariant `filledQty + remaining = orderQty` holds after every accepted fill.

## Slippage

Slippage is signed and measured against the reference price:

- `BUY`: `gross - referenceNotional`;
- `SELL`: `referenceNotional - gross`.

A positive value means the execution was worse than the reference price for both sides; a negative value means it was better. Slippage is a derived reporting value and does not affect acceptance or state updates. It is computed over mathematical integers, so it is not limited by the unsigned 64-bit state fields.

## Conservation and limits

For an accepted sequence, `filledQty` equals the sum of accepted fill quantities, `gross` equals the sum of accepted fill gross amounts, `fees` equals the sum of accepted fill fees, and `referenceNotional` equals `referencePrice` times the sum of accepted fill quantities. Fees include all fill fees regardless of side; this contract does not model fee schedules or rebates. Zero-quantity and zero-gross fills are rejected so that no-op fills cannot advance state.

Out of scope for v0.1: limit prices, partial-fill generation, cancellations and amendments, multi-order books, position-level risk limits, and cash or inventory settlement. Those remain follow-up work.
