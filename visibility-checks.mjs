import {PERIOD, decisionBoundary, findLeaks, leakyLatest, visibilitySnapshot, visibleBars, visibleThrough} from "./visibility.mjs";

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
