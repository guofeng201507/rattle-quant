// Time visibility for fixed-period UTC bars, independent of any data loader.
// Timestamps are integer seconds since 1970-01-01T00:00:00Z.
// A bar is visible only after it has closed, is actually available, and its
// whole interval fits inside one supplied trading session when sessions are
// given. Visible duplicate opens are resolved deterministically.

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

function normalizeSessions(sessions) {
  if (sessions === undefined) return undefined;
  if (!Array.isArray(sessions)) throw new TypeError("sessions must be an array");
  return sessions.map((session, index) => {
    if (!session || typeof session !== "object")
      throw new TypeError(`sessions[${index}] must be an object`);
    const start = finite(session.start, `sessions[${index}].start`);
    const end = finite(session.end, `sessions[${index}].end`);
    if (end < start) throw new RangeError("session end must be greater than or equal to start");
    return {start, end};
  });
}

function fitsSessions(open, close, sessions) {
  if (sessions === undefined) return true;
  return sessions.some(session => session.start <= open && close <= session.end);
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

// A bar is visible at `boundary` only if it has closed, its actual
// availability time is no later than the boundary, and it fits inside one
// supplied session. Equality is visible.
export function isVisible(bar, boundary, barPeriod, sessions) {
  const barSeconds = period(barPeriod);
  const open = finite(bar.open, "bar.open");
  const close = open + barSeconds;
  const available = bar.availableAt === undefined ? close : finite(bar.availableAt, "bar.availableAt");
  const normalizedSessions = normalizeSessions(sessions);
  return close <= boundary && available <= boundary &&
    fitsSessions(open, close, normalizedSessions);
}

function canonicalId(bar) {
  return String(bar.id ?? "");
}

function preferDuplicate(candidate, current, barSeconds) {
  const candidateAvailable = availableOf(candidate, barSeconds);
  const currentAvailable = availableOf(current, barSeconds);
  if (candidateAvailable !== currentAvailable) return candidateAvailable > currentAvailable;
  return canonicalId(candidate) > canonicalId(current);
}

export function visibleBars(bars, {clock, drivePeriod, barPeriod, includeCurrent = false, sessions}) {
  if (!Array.isArray(bars)) throw new TypeError("bars must be an array");
  const boundary = decisionBoundary(clock, drivePeriod, includeCurrent);
  const barSeconds = period(barPeriod);
  const normalizedSessions = normalizeSessions(sessions);
  const visible = bars
    .filter(bar => isVisible(bar, boundary, barSeconds, normalizedSessions))
    .slice()
    .sort((left, right) => left.open - right.open);
  const normalized = [];
  for (const bar of visible) {
    const last = normalized[normalized.length - 1];
    if (last && last.open === bar.open) {
      if (preferDuplicate(bar, last, barSeconds)) normalized[normalized.length - 1] = bar;
    } else {
      normalized.push(bar);
    }
  }
  return normalized;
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

export function subscriptionSnapshot(bars, {
  clock, drivePeriod, includeCurrent = false, periods, sessions,
}) {
  if (!Array.isArray(bars)) throw new TypeError("bars must be an array");
  if (!Array.isArray(periods) || !periods.length)
    throw new TypeError("periods must be a non-empty array");
  const boundary = decisionBoundary(clock, drivePeriod, includeCurrent);
  const normalizedSessions = normalizeSessions(sessions);
  const snapshots = {};
  for (const rawPeriod of periods) {
    const label = typeof rawPeriod === "string" ? rawPeriod : String(rawPeriod);
    if (Object.prototype.hasOwnProperty.call(snapshots, label))
      throw new TypeError(`duplicate period: ${label}`);
    const seconds = period(rawPeriod);
    const snapshot = visibilitySnapshot(bars, {
      clock, drivePeriod, includeCurrent, barPeriod: rawPeriod, sessions: normalizedSessions,
    });
    snapshots[label] = {
      barPeriod: seconds,
      cutoff: snapshot.cutoff,
      latest: snapshot.latest,
      visibleIds: snapshot.visibleIds,
    };
  }
  return {boundary, periods: snapshots};
}

// Returns every bar in `selected` that violates the visibility condition.
export function findLeaks(selected, {clock, drivePeriod, barPeriod, includeCurrent = false, sessions}) {
  const boundary = decisionBoundary(clock, drivePeriod, includeCurrent);
  const barSeconds = period(barPeriod);
  const normalizedSessions = normalizeSessions(sessions);
  return selected.filter(bar => !isVisible(bar, boundary, barSeconds, normalizedSessions));
}

// Deliberately broken selector used by the leakage test. It ignores close,
// actual availability and session boundaries, so a future bar appears.
export function leakyLatest(bars) {
  if (!Array.isArray(bars) || !bars.length) return null;
  return bars.slice().sort((left, right) => left.open - right.open)[bars.length - 1];
}
