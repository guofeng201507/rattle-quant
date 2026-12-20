# Spot ledger v0.1

State is [last sequence number, quote cash, base inventory]. A fill is [sequence number, side, base quantity, gross quote amount, quote fee]. All numbers are unsigned 64-bit integers. Each asset has a fixed smallest unit for the whole replay. The feed supplies gross amounts and fees. Price rounding and fee computation are outside this contract.

Reject malformed inputs before applying a transition. Evaluate arithmetic in mathematical integers and check bounds before narrowing. Require the immediate successor sequence number without wraparound, positive quantity and gross amount, and side BUY or SELL. There is no borrowing or short selling.

| Side | New cash | New inventory |
| --- | --- | --- |
| BUY | cash − gross − fee | inventory + quantity |
| SELL | cash + gross − fee | inventory − quantity |

Accept exactly when all preconditions hold and both results fit in unsigned 64 bits. On acceptance, advance the sequence number. On rejection, preserve the entire state. Stop replay at the first rejected event and report its index, starting from zero.

Proof obligations include exact balance changes, nonnegative balances, no accepted sequence reuse and atomic rejection. A sequence number alone cannot detect the same economic fill resubmitted under a new number.

The test vectors use decimal strings to preserve all 64 bits. Fields are initial state, fill, acceptance flag and expected final state.

## Wire format

Numeric fields must match `0|[1-9][0-9]*` in full and fit uint64. A malformed numeric field or tuple raises a decoding error. An unknown side is a domain rejection. Replay decodes one row at a time, so it never inspects rows past the first rejection. The typed Rattle prototype assumes the adapter has already validated the side and decoded all numeric fields.
