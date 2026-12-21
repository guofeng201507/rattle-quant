// Time visibility for fixed-period UTC bars, independent of any data loader.
// Timestamps are integer seconds since 1970-01-01T00:00:00Z.

export const PERIOD = {
  "1m": 60,
  "1h": 3600,
  "4h": 14400,
  "1d": 86400,
  "1w": 604800,
};

function finite(value, name) {
  if (!Number.isSafeInteger(value)) throw new TypeError(`${name} must be an integer`);
  return value;
}

function period(value) {
  if (typeof value === "string") {
    if (!(value in PERIOD)) throw new TypeError(`unknown period: ${value}`);
    return PERIOD[value];
  }
  if (!Number.isSafeInteger(value) || value <= 0) throw new TypeError("invalid period");
  return value;
}

export function decisionBoundary(clock, drivePeriod, includeCurrent) {
  finite(clock, "clock");
  const drive = period(drivePeriod);
  return clock + (includeCurrent ? drive : 0);
}

function closeOf(bar, barPeriod) {
  return finite(bar.open, "bar.open") + barPeriod;
}

function availableOf(bar, barPeriod) {
  return bar.availableAt === undefined ? closeOf(bar, barPeriod) : finite(bar.availableAt, "bar.availableAt");
}

// A bar is visible at `boundary` only if it has closed and its actual
// availability time is no later than the boundary. Equality is visible.
export function isVisible(bar, boundary, barPeriod) {
  const barSeconds = period(barPeriod);
  const close = closeOf(bar, barSeconds);
  const available = availableOf(bar, barSeconds);
  return close <= boundary && available <= boundary;
}

export function visibleBars(bars, {clock, drivePeriod, barPeriod, includeCurrent = false}) {
  if (!Array.isArray(bars)) throw new TypeError("bars must be an array");
  const boundary = decisionBoundary(clock, drivePeriod, includeCurrent);
  const barSeconds = period(barPeriod);
  return bars
    .filter(bar => isVisible(bar, boundary, barSeconds))
    .slice()
    .sort((left, right) => left.open - right.open);
}

export function visibleThrough(bars, options) {
  const visible = visibleBars(bars, options);
  return visible.length ? visible[visible.length - 1] : null;
}

export function visibilitySnapshot(bars, options) {
  const boundary = decisionBoundary(options.clock, options.drivePeriod, options.includeCurrent ?? false);
  const barSeconds = period(options.barPeriod);
  const visible = visibleBars(bars, options);
  const latest = visible.length ? visible[visible.length - 1] : null;
  return {
    boundary,
    cutoff: boundary - barSeconds,
    latest: latest ? latest.id : null,
    visibleIds: visible.map(bar => bar.id),
  };
}

// Returns every bar in `selected` that violates the visibility condition.
export function findLeaks(selected, {clock, drivePeriod, barPeriod, includeCurrent = false}) {
  const boundary = decisionBoundary(clock, drivePeriod, includeCurrent);
  const barSeconds = period(barPeriod);
  return selected.filter(bar => !isVisible(bar, boundary, barSeconds));
}

// Deliberately broken selector used by the leakage test. It ignores both the
// close cutoff and actual availability, so a future bar appears.
export function leakyLatest(bars) {
  if (!Array.isArray(bars) || !bars.length) return null;
  return bars.slice().sort((left, right) => left.open - right.open)[bars.length - 1];
}
