# Time visibility v0.2

An independent, selector-level model of which fixed-period UTC bars are visible at a decision time. It is implemented in [visibility.mjs](visibility.mjs) and exercised with synthetic UTC bars in [visibility-checks.mjs](visibility-checks.mjs). It does not read a data source, a strategy, or a clock; callers supply integer timestamps, an optional session calendar and a bar catalog.

## Time model

All timestamps are integer seconds since `1970-01-01T00:00:00Z`. A bar has an `id`, a UTC `open` time, and an optional actual `availableAt` time. For a target bar period `P`, the bar closes at `open + P`. If `availableAt` is omitted, it defaults to the close time. A bar is therefore usable only after it has both closed and become actually available.

Periods are fixed integers: `1m = 60`, `1h = 3600`, `4h = 14400`, `1d = 86400`, `1w = 604800`, or any positive integer number of seconds. Weekly schedules use UTC Monday `00:00` opens for weekly bars, or a weekly driving period over daily bars.

## Boundary and visibility

Given a driving open time `clock`, driving period `D`, target bar period `P`, and a flag `includeCurrent`:

1. Decision boundary: `B = clock + (includeCurrent ? D : 0)`.
2. Open-time cutoff: `cutoff = B - P`.
3. A catalog bar is visible exactly when `open + P <= B`, `availableAt <= B`, and it fits the optional session calendar.
4. Equality counts as visible for the close and availability checks.
5. The selected bar is the visible bar with the latest `open`, or `null` if none is visible.

Gaps are never backfilled or synthesized: only bars present in the input catalog can be selected. Missing opens are skipped, and a later bar is never pulled into an earlier decision. A future bar in the catalog has no effect on any decision before it is both closed and available.

## Session calendars

An optional `sessions` option is an array of explicit integer intervals `{start, end}`. When supplied, a bar is calendar-eligible only when its whole interval lies within one session:

```
session.start <= open  and  open + P <= session.end
```

A bar that starts before a session, extends beyond its end, or covers an overnight/weekend gap between sessions is excluded even after it has closed and become available. Session boundaries are inclusive at both ends, multiple sessions are supported, and an empty session list makes no bar eligible. Malformed sessions (non-array, non-integer boundaries, or `end < start`) raise `TypeError` or `RangeError`. Sessions are explicit caller inputs; no exchange holiday or daylight-saving database is bundled.

## Duplicate and out-of-order bars

Visible bars are sorted by `open` regardless of catalog order. If several visible records share the same `open`, the selector keeps one record: the one with the latest actual availability time, breaking an exact availability tie by the greater `id` string. An unavailable duplicate revision does not hide an older visible record, because normalization runs on the visible set. Consequently selecting a latest bar is independent of input order for a fixed set of visible records, and duplicate opens cannot produce two selected bars.

## Multi-period subscriptions

`subscriptionSnapshot(bars, options)` accepts a non-empty `periods` array and evaluates the same boundary once for every period, returning each period's `barPeriod`, `cutoff`, `latest` and `visibleIds`. Duplicate period labels and empty lists raise `TypeError`. This models multi-timeframe subscriptions without sharing mutable selector state: for periods `P1 <= P2`, any bar visible at `P2` is also visible at `P1`, so the selected open of `P2` never exceeds the selected open of `P1` when both exist.

## Required cases

`visibility-checks.mjs` runs 43 synthetic cases covering:

- `1m`, `1h`, `4h`, `1d` and weekly fixed periods.
- Equality at the close time and at the actual availability time.
- Cross-day and cross-year UTC boundaries.
- Gaps in the catalog without backfilling.
- Weekly bar schedules and a weekly driving schedule over daily bars.
- Delayed actual availability that blocks an otherwise closed bar.
- Explicit session calendars: start/end equality, bars crossing a session end, overnight/world-session exclusion, multiple sessions and sessions combined with delayed availability.
- Duplicate opens: unavailable revision does not hide an older visible bar, latest available duplicate wins, deterministic id tie-break independent of input order, and out-of-order catalogs.
- Multi-period subscription snapshots and cross-period selected-open ordering, plus session-aware leak detection.
- Future-bar injection: a correct selector leaves its snapshot unchanged, and the leak detector flags a deliberately leaky selector that exposes the injected bar or a not-yet-closed bar.
- Malformed integer timestamps, unknown periods, malformed sessions and invalid subscription period lists.

## Scope and limits

This module defines the visibility of bars returned by its API. It cannot imply that an arbitrary strategy is unable to bypass the data entry point: a strategy could read raw files, another API, or future rows directly unless data access is mediated and audited. End-to-end non-leakage requires withholding future data from the strategy process or enforcing a mediated, provenance-checked data interface. Sessions are caller-supplied intervals, not an exchange calendar service; revised bars and external release schedules beyond explicit `availableAt` are not modeled.

A selector-level Rattle implementation and AnTT model live in `rattle/time/`. The proved build checks the `boundary` and `is_visible` contracts plus 40 machine-checked selector theorems: 16 in [Visibility.antt](rattle/time/proofs/Visibility.antt) and 24 in [Calendar.antt](rattle/time/proofs/Calendar.antt). They cover boundary monotonicity, equality visibility, cutoff equivalence, latest-selection uniqueness, non-interference from non-visible bars, session interval bounds and calendar monotonicity, calendar-aware selection, multi-period visibility and selected-open monotonicity, and insertion invariance for older, duplicate and newer visible bars. These theorems cover the mathematical visibility predicate and selection relation, not a data loader, a clock source, session data or private decision traces. See [EVIDENCE.md](EVIDENCE.md) for scope and hashes.
