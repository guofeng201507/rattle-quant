# Spot ledger with cost and realized P&L v0.2

This contract extends [SPEC.md](SPEC.md) with total cost basis and cumulative realized P&L for a long-only spot pair. All amounts are integer quote ticks; base quantities are integer lots. Each replay uses a fixed smallest unit. The feed supplies gross amounts and fees. Price generation, fee recomputation, slippage and strategy decisions are outside this contract.

## State and inputs

State is `[last, cash, units, cost, realized]`:

- `last`, `cash`, `units`: unsigned 64-bit integers, as in v0.1.
- `cost`: unsigned 64-bit total acquisition cost of the current open position, including buy fees. It is zero when the position is flat.
- `realized`: signed 128-bit cumulative realized P&L in quote ticks.

A fill is `[seq, side, qty, gross, fee]` as in v0.1: `seq`, `qty`, `gross`, `fee` are unsigned 64-bit integers and `side` is `BUY` or `SELL`.

## Acceptance

Reject malformed inputs before applying a transition. Evaluate arithmetic in mathematical integers and check bounds before narrowing. Require:

- `seq = last + 1` without wraparound;
- positive `qty` and positive `gross`;
- `side` is `BUY` or `SELL`;
- for `BUY`: `gross + fee <= cash`, `units + qty < 2^64`, and `cost + gross + fee < 2^64`;
- for `SELL`: `qty <= units`, `fee <= cash + gross`, and `cash + gross - fee < 2^64`;
- for both sides, the resulting `realized` value fits signed 128-bit range.

On rejection, preserve the entire state.

## Transitions

| Side | Cash | Units | Cost | Realized P&L |
| --- | --- | --- | --- | --- |
| BUY | `cash - gross - fee` | `units + qty` | `cost + gross + fee` | unchanged |
| SELL | `cash + gross - fee` | `units - qty` | `cost - removed` | `realized + (gross - fee) - removed` |

For `SELL`, `removed` is:

- `cost` when `qty == units` (a full close), so the new cost is exactly zero;
- `floor(cost * qty / units)` when `qty < units` (a partial close). The integer division remainder stays in the cost of the remaining open units.

The sell fee reduces proceeds even when it is larger than `gross`; the trade is still accepted if cash can cover the net debit and the other preconditions hold. On a full close the entire remaining cost basis is removed, so no rounding remainder is left behind.

## Wire format

Numeric fields use canonical decimal strings. Unsigned fields must match `0|[1-9][0-9]*` and fit uint64. The signed `realized` field must match `0|-?[1-9][0-9]*` and fit int128. A malformed numeric field or tuple raises a decoding error. An unknown side is a domain rejection. The typed Rattle prototype assumes the adapter has already validated the side and decoded all numeric fields.

## Conservation and limits

For an accepted sequence, cash and units follow v0.1. Cost equals the sum of accepted buy outlays minus removed cost on accepted sells, and realized P&L equals the sum over accepted sells of net proceeds minus removed cost. Cost and realized P&L are accounting fields; they do not establish that a fill was realistic, that the supplied fee was correct, or that the strategy made money.
