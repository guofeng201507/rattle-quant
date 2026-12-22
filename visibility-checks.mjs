import {PERIOD, decisionBoundary, findLeaks, leakyLatest, subscriptionSnapshot, visibilitySnapshot, visibleBars, visibleThrough} from "./visibility.mjs";

const at = text => Date.parse(`${text}Z`) / 1000;
const expect = (condition, context) => {
  if (!condition) throw new Error(JSON.stringify(context));
};
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const ids = bars => bars.map(bar => bar.id);

export function checkVisibility() {
  let cases = 0;
  const check = (name, bars, options, expectedLatest, expectedVisible) => {
    const snapshot = visibilitySnapshot(bars, options);
    const latest = visibleThrough(bars, options);
    const visible = visibleBars(bars, options);
    expect(snapshot.latest === expectedLatest, {name, snapshot, expectedLatest});
    expect(latest === null ? expectedLatest === null : latest.id === expectedLatest, {name, latest});
    expect(same(snapshot.visibleIds, expectedVisible), {name, snapshot, expectedVisible});
    expect(same(ids(visible), expectedVisible), {name, visible});
    expect(findLeaks(visible, options).length === 0, {name, visible});
    cases++;
    return snapshot;
  };

  const minuteBars = [
    {id: "m0", open: at("2026-01-01T00:00:00")},
    {id: "m1", open: at("2026-01-01T00:01:00")},
    {id: "m2", open: at("2026-01-01T00:02:00")},
  ];
  const minuteFalse = {clock: at("2026-01-01T00:02:00"), drivePeriod: "1m", barPeriod: "1m", includeCurrent: false};
  const minuteSnapshot = check("1m closed before close", minuteBars, minuteFalse, "m1", ["m0", "m1"]);
  expect(minuteSnapshot.boundary === at("2026-01-01T00:02:00"), {minuteSnapshot});
  expect(minuteSnapshot.cutoff === at("2026-01-01T00:01:00"), {minuteSnapshot});
  const minuteTrueSnapshot = check("1m allow current equality",
    minuteBars, {...minuteFalse, includeCurrent: true}, "m2", ["m0", "m1", "m2"]);
  expect(minuteTrueSnapshot.cutoff === at("2026-01-01T00:02:00"), {minuteTrueSnapshot});
  check("1m one second before close", minuteBars,
    {clock: at("2026-01-01T00:01:59"), drivePeriod: "1m", barPeriod: "1m"}, "m0", ["m0"]);

  const hourBars = [
    {id: "h23", open: at("2026-01-01T23:00:00")},
    {id: "h00", open: at("2026-01-02T00:00:00")},
  ];
  check("1h cross-day allow current", hourBars,
    {clock: at("2026-01-02T00:00:00"), drivePeriod: "1h", barPeriod: "1h", includeCurrent: true},
    "h00", ["h23", "h00"]);
  check("1h cross-day equality at close", hourBars,
    {clock: at("2026-01-02T00:00:00"), drivePeriod: "1h", barPeriod: "1h", includeCurrent: false},
    "h23", ["h23"]);

  const fourHourBars = [
    {id: "b00", open: at("2026-01-01T00:00:00")},
    {id: "b04", open: at("2026-01-01T04:00:00")},
    {id: "b08", open: at("2026-01-01T08:00:00")},
  ];
  check("4h equality at close", fourHourBars,
    {clock: at("2026-01-01T08:00:00"), drivePeriod: "4h", barPeriod: "4h", includeCurrent: false},
    "b04", ["b00", "b04"]);
  check("4h allow current bar", fourHourBars,
    {clock: at("2026-01-01T08:00:00"), drivePeriod: "4h", barPeriod: "4h", includeCurrent: true},
    "b08", ["b00", "b04", "b08"]);

  const dayBars = [
    {id: "d31", open: at("2026-12-31T00:00:00")},
    {id: "d01", open: at("2027-01-01T00:00:00")},
    {id: "d02", open: at("2027-01-02T00:00:00")},
  ];
  check("1d cross-year equality at close", dayBars,
    {clock: at("2027-01-01T00:00:00"), drivePeriod: "1d", barPeriod: "1d", includeCurrent: false},
    "d31", ["d31"]);
  check("1d cross-year allow current", dayBars,
    {clock: at("2027-01-01T00:00:00"), drivePeriod: "1d", barPeriod: "1d", includeCurrent: true},
    "d01", ["d31", "d01"]);

  const gapBars = [
    {id: "g0", open: at("2026-01-01T00:00:00")},
    {id: "g1", open: at("2026-01-01T01:00:00")},
    // 02:00 is missing: never synthesize or backfill it.
    {id: "g3", open: at("2026-01-01T03:00:00")},
  ];
  check("gap does not backfill", gapBars,
    {clock: at("2026-01-01T03:30:00"), drivePeriod: "1h", barPeriod: "1h", includeCurrent: false},
    "g1", ["g0", "g1"]);
  check("gap later bar becomes visible after close", gapBars,
    {clock: at("2026-01-01T03:30:00"), drivePeriod: "1h", barPeriod: "1h", includeCurrent: true},
    "g3", ["g0", "g1", "g3"]);

  const delayedBars = [
    {id: "a0", open: at("2026-01-01T00:00:00")},
    {id: "a1", open: at("2026-01-01T01:00:00"), availableAt: at("2026-01-01T04:00:00")},
  ];
  check("availability blocks closed bar", delayedBars,
    {clock: at("2026-01-01T03:59:00"), drivePeriod: "1h", barPeriod: "1h", includeCurrent: false},
    "a0", ["a0"]);
  check("availability equality", delayedBars,
    {clock: at("2026-01-01T04:00:00"), drivePeriod: "1h", barPeriod: "1h", includeCurrent: true},
    "a1", ["a0", "a1"]);
  check("availability default is close", delayedBars,
    {clock: at("2026-01-01T00:00:00"), drivePeriod: "1h", barPeriod: "1h", includeCurrent: false},
    null, []);

  const weeklyBars = [
    {id: "w1", open: at("2026-12-21T00:00:00")},
    {id: "w2", open: at("2026-12-28T00:00:00")},
    {id: "w3", open: at("2027-01-04T00:00:00")},
  ];
  check("weekly bars cross-year equality", weeklyBars,
    {clock: at("2027-01-04T00:00:00"), drivePeriod: "1w", barPeriod: "1w", includeCurrent: false},
    "w2", ["w1", "w2"]);
  check("weekly bars allow current", weeklyBars,
    {clock: at("2027-01-04T00:00:00"), drivePeriod: "1w", barPeriod: "1w", includeCurrent: true},
    "w3", ["w1", "w2", "w3"]);

  const dailyBars = [
    {id: "sun", open: at("2027-01-03T00:00:00")},
    {id: "mon", open: at("2027-01-04T00:00:00")},
  ];
  check("weekly decision schedule on daily bars", dailyBars,
    {clock: at("2027-01-04T00:00:00"), drivePeriod: "1w", barPeriod: "1d", includeCurrent: false},
    "sun", ["sun"]);
  check("weekly decision schedule allows current day", dailyBars,
    {clock: at("2027-01-04T00:00:00"), drivePeriod: "1w", barPeriod: "1d", includeCurrent: true},
    "mon", ["sun", "mon"]);

  const session = [{start: at("2026-01-01T09:30:00"), end: at("2026-01-01T16:00:00")}];
  const sessionBars = [
    {id: "s_pre", open: at("2026-01-01T09:00:00")},
    {id: "s_start", open: at("2026-01-01T09:30:00")},
    {id: "s_inside", open: at("2026-01-01T10:00:00")},
    {id: "s_end", open: at("2026-01-01T15:00:00")},
    {id: "s_cross", open: at("2026-01-01T15:30:00")},
  ];
  check("session requires whole bar inside session", sessionBars,
    {clock: at("2026-01-01T16:00:00"), drivePeriod: "1h", barPeriod: "1h", sessions: session},
    "s_end", ["s_start", "s_inside", "s_end"]);
  check("current boundary still cannot cross session end", sessionBars,
    {clock: at("2026-01-01T16:00:00"), drivePeriod: "1h", barPeriod: "1h", includeCurrent: true, sessions: session},
    "s_end", ["s_start", "s_inside", "s_end"]);
  const sessions = [
    {start: at("2026-01-01T09:30:00"), end: at("2026-01-01T16:00:00")},
    {start: at("2026-01-02T09:30:00"), end: at("2026-01-02T16:00:00")},
  ];
  const multiSessionBars = [
    {id: "day1", open: at("2026-01-01T10:00:00")},
    {id: "overnight", open: at("2026-01-01T23:00:00")},
    {id: "day2", open: at("2026-01-02T10:00:00")},
  ];
  check("multiple sessions exclude overnight bar", multiSessionBars,
    {clock: at("2026-01-02T12:00:00"), drivePeriod: "1h", barPeriod: "1h", sessions},
    "day2", ["day1", "day2"]);

  const delayedSessionBars = [
    {id: "ds0", open: at("2026-01-01T10:00:00")},
    {id: "ds1", open: at("2026-01-01T11:00:00"), availableAt: at("2026-01-01T18:00:00")},
  ];
  check("session and delayed availability block bar", delayedSessionBars,
    {clock: at("2026-01-01T17:00:00"), drivePeriod: "1h", barPeriod: "1h", sessions: session},
    "ds0", ["ds0"]);
  check("session and availability equality", delayedSessionBars,
    {clock: at("2026-01-01T18:00:00"), drivePeriod: "1h", barPeriod: "1h", sessions: session},
    "ds1", ["ds0", "ds1"]);

  const duplicateOpen = at("2026-01-01T10:00:00");
  const revisionBars = [
    {id: "rev_new", open: duplicateOpen, availableAt: at("2026-01-01T12:00:00")},
    {id: "rev_old", open: duplicateOpen, availableAt: at("2026-01-01T11:00:00")},
  ];
  check("unavailable revision does not hide visible duplicate", revisionBars,
    {clock: at("2026-01-01T11:00:00"), drivePeriod: "1h", barPeriod: "1h"},
    "rev_old", ["rev_old"]);
  check("latest available duplicate wins when both visible", revisionBars,
    {clock: at("2026-01-01T12:00:00"), drivePeriod: "1h", barPeriod: "1h"},
    "rev_new", ["rev_new"]);
  const tieBars = [
    {id: "a", open: duplicateOpen},
    {id: "b", open: duplicateOpen},
  ];
  const tieReverse = [...tieBars].reverse();
  const tieOne = check("duplicate tie break by id", tieBars,
    {clock: at("2026-01-01T12:00:00"), drivePeriod: "1h", barPeriod: "1h"},
    "b", ["b"]);
  const tieTwo = check("duplicate tie break independent of order", tieReverse,
    {clock: at("2026-01-01T12:00:00"), drivePeriod: "1h", barPeriod: "1h"},
    "b", ["b"]);
  expect(same(tieOne, tieTwo), {tieOne, tieTwo});
  cases++;
  const unorderedBars = [
    {id: "u2", open: at("2026-01-01T02:00:00")},
    {id: "u0", open: at("2026-01-01T00:00:00")},
    {id: "u1", open: at("2026-01-01T01:00:00"), availableAt: at("2026-01-01T02:30:00")},
  ];
  check("out-of-order catalog is sorted and selected", unorderedBars,
    {clock: at("2026-01-01T03:00:00"), drivePeriod: "1h", barPeriod: "1h"},
    "u2", ["u0", "u1", "u2"]);

  const subscriptionBars = [
    {id: "t0930", open: at("2026-01-01T09:30:00")},
    {id: "t1000", open: at("2026-01-01T10:00:00")},
    {id: "t1200", open: at("2026-01-01T12:00:00")},
    {id: "t1500", open: at("2026-01-01T15:00:00")},
  ];
  const subscriptionOptions = {
    clock: at("2026-01-01T17:00:00"), drivePeriod: "1h", includeCurrent: false,
    periods: ["1h", "4h"], sessions: session,
  };
  const subscriptions = subscriptionSnapshot(subscriptionBars, subscriptionOptions);
  expect(subscriptions.periods["1h"].latest === "t1500" &&
    subscriptions.periods["4h"].latest === "t1200", {subscriptions});
  const oneHour = visibilitySnapshot(subscriptionBars, {
    clock: subscriptionOptions.clock, drivePeriod: "1h", includeCurrent: false,
    barPeriod: "1h", sessions: session,
  });
  const fourHour = visibilitySnapshot(subscriptionBars, {
    clock: subscriptionOptions.clock, drivePeriod: "1h", includeCurrent: false,
    barPeriod: "4h", sessions: session,
  });
  expect(same(subscriptions.periods["1h"].visibleIds, oneHour.visibleIds) &&
    same(subscriptions.periods["4h"].visibleIds, fourHour.visibleIds), {subscriptions});
  expect(fourHour.latest !== null ? fourHour.visibleIds.length > 0 : true, {fourHour});
  const latest4h = subscriptionBars.find(bar => bar.id === subscriptions.periods["4h"].latest);
  const latest1h = subscriptionBars.find(bar => bar.id === subscriptions.periods["1h"].latest);
  expect(latest4h.open <= latest1h.open, {latest4h, latest1h});
  cases += 2;
  const sessionLeak = findLeaks([{id: "s_cross", open: at("2026-01-01T15:30:00")}], {
    clock: at("2026-01-01T17:00:00"), drivePeriod: "1h", barPeriod: "1h", sessions: session,
  });
  expect(sessionLeak.length === 1 && sessionLeak[0].id === "s_cross", {sessionLeak});
  cases++;

  // Inject a future bar: the correct selector must not change its snapshot, and
  // the leak detector must flag a selector that exposes it.
  const baseBars = [
    {id: "p0", open: at("2026-01-01T00:00:00")},
    {id: "p1", open: at("2026-01-01T01:00:00")},
  ];
  const future = {id: "p_future", open: at("2026-01-01T02:00:00")};
  const injectOptions = {clock: at("2026-01-01T01:15:00"), drivePeriod: "1h", barPeriod: "1h", includeCurrent: false};
  const before = visibilitySnapshot(baseBars, injectOptions);
  const after = visibilitySnapshot([...baseBars, future], injectOptions);
  expect(same(before, after) && after.latest === "p0", {before, after});
  cases++;
  const leaky = leakyLatest([...baseBars, future]);
  const leaks = findLeaks([leaky], injectOptions);
  expect(leaks.length === 1 && leaks[0].id === "p_future", {leaks});
  const boundaryLeak = [...baseBars, future].filter(bar => bar.open <= injectOptions.clock);
  const boundaryLeaks = findLeaks(boundaryLeak, injectOptions);
  expect(boundaryLeaks.length === 1 && boundaryLeaks[0].id === "p1", {boundaryLeaks});
  cases += 2;

  expect(decisionBoundary(0, "4h", true) === PERIOD["4h"], "boundary");
  for (const bad of [
    () => decisionBoundary(0, "2h", false),
    () => decisionBoundary(1.5, "1m", false),
    () => visibleBars([{id: "x", open: 0, availableAt: Number.NaN}],
      {clock: 0, drivePeriod: "1m", barPeriod: "1m"}),
    () => visibleBars([{id: "x", open: 0}],
      {clock: 0, drivePeriod: "1m", barPeriod: "1m", sessions: "bad"}),
    () => visibleBars([{id: "x", open: 0}],
      {clock: 0, drivePeriod: "1m", barPeriod: "1m", sessions: [{start: 10, end: 5}]}),
    () => visibleBars([{id: "x", open: 0}],
      {clock: 0, drivePeriod: "1m", barPeriod: "1m", sessions: [{start: 1.5, end: 5}]}),
    () => subscriptionSnapshot([{id: "x", open: 0}],
      {clock: 0, drivePeriod: "1m", periods: []}),
    () => subscriptionSnapshot([{id: "x", open: 0}],
      {clock: 0, drivePeriod: "1m", periods: ["1h", "1h"]}),
  ]) {
    let threw = false;
    try { bad(); } catch { threw = true; }
    expect(threw, "malformed input");
    cases++;
  }
  return {visibilityCases: cases};
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(checkVisibility());
}
