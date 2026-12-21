# Time visibility v0.1

An independent, selector-level model of which fixed-period UTC bars are visible at a decision time. It is implemented in [visibility.mjs](visibility.mjs) and exercised with synthetic UTC bars in [visibility-checks.mjs](visibility-checks.mjs). It does not read a data source, a strategy, or a clock; callers supply integer timestamps and a bar catalog.

## Time model

All timestamps are integer seconds since `1970-01-01T00:00:00Z`. A bar has an `id`, a UTC `open` time, and an optional actual `availableAt` time. For a target bar period `P`, the bar closes at `open + P`. If `availableAt` is omitted, it defaults to the close time. A bar is therefore usable only after it has both closed and become actually available.

Periods are fixed integers: `1m = 60`, `1h = 3600`, `4h = 14400`, `1d = 86400`, `1w = 604800`, or any positive integer number of seconds. Weekly schedules use UTC Monday `00:00` opens for weekly bars, or a weekly driving period over daily bars.

## Boundary and visibility

Given a driving open time `clock`, driving period `D`, target bar period `P`, and a flag `includeCurrent`:

1. Decision boundary: `B = clock + (includeCurrent ? D : 0)`.
2. Open-time cutoff: `cutoff = B - P`.
3. A catalog bar is visible exactly when `open + P <= B` and `availableAt <= B`.
4. Equality counts as visible for both the close and availability checks.
5. The selected bar is the visible bar with the latest `open`, or `null` if none is visible.

Gaps are never backfilled or synthesized: only bars present in the input catalog can be selected. Missing opens are skipped, and a later bar is never pulled into an earlier decision. A future bar in the catalog has no effect on any decision before it is both closed and available.

## Required cases

The checks cover:

- `1m`, `1h`, `4h`, and `1d` fixed periods.
- Equality at the close time and at the actual availability time.
- Cross-day and cross-year UTC boundaries.
- Gaps in the catalog without backfilling.
- Weekly bar schedules and a weekly driving schedule over daily bars.
- Delayed actual availability that blocks an otherwise closed bar.
- A future-bar injection test: a correct selector leaves its snapshot unchanged, and the leak detector flags a deliberately leaky selector that exposes the injected bar or a not-yet-closed bar.
- Malformed integer timestamps and unknown periods raise `TypeError`.

## Scope and limits

This module defines the visibility of bars returned by its API. It cannot imply that an arbitrary strategy is unable to bypass the data entry point: a strategy could read raw files, another API, or future rows directly unless data access is mediated and audited. End-to-end non-leakage requires withholding future data from the strategy process or enforcing a mediated, provenance-checked data interface. Stock calendars, revised bars, revisions with delayed publication, and external release schedules are not modeled here; delayed publication is represented only by the explicit `availableAt` field.

A selector-level Rattle implementation and AnTT model live in `rattle/time/`. The proved build checks the `boundary` and `is_visible` contracts plus selector properties including boundary monotonicity, equality visibility, cutoff equivalence, latest-selection uniqueness and non-interference from non-visible bars. These theorems cover the visibility predicate and selection relation, not a data loader, a clock source or private decision traces. See [EVIDENCE.md](EVIDENCE.md) for scope and hashes.
