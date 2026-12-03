import test from "node:test";
import assert from "node:assert/strict";
import {
  reference,
  balance,
  history,
  project,
  projectDaily,
  demoDailyHistory,
  demandAt,
  capacityAt,
  comparePlans,
  interventions,
  seasonalStatistics,
  toCubicMetres,
  M3_PER_TMC,
  rainfallVolumeM3,
  feetToMetres,
  interpolateCapacity,
} from "../lib/model.mjs";

const close = (actual, expected, tolerance = 1e-8) =>
  assert.ok(
    Math.abs(actual - expected) < tolerance,
    `${actual} should equal ${expected}`,
  );
test("same starting storage yields different reserve-safe releases", () => {
  const n = reference("normal"),
    d = reference("drought");
  assert.equal(n.storage, d.storage);
  close(n.allocation, 2.7);
  close(n.remaining, 17.3);
  close(n.surplus, 2.3);
  close(d.allocation, 0.81);
  close(d.remaining, 12.19);
  close(d.shortfall, 2.81);
  close(d.maximumWithdrawal, 6.19);
  close(n.recommended, 9);
  close(d.recommended, 6.19);
  assert.equal(n.risk, "Normal");
  assert.equal(d.risk, "High risk");
});
test("case population assumptions reproduce daily demand", () => {
  close(demandAt(0).domesticMLD, 270);
  close(demandAt(10).population / 1e6, 2.688, 0.001);
  close(demandAt(10).domesticMLD, 362.86, 0.01);
});
test("normalisation uses duration for rates and area for direct precipitation", () => {
  close(toCubicMetres(1, "TMC"), M3_PER_TMC);
  close(toCubicMetres(1, "ML"), 1000);
  close(toCubicMetres(1, "MLD", 86400), 1000);
  close(toCubicMetres(1000, "L"), 1);
  close(toCubicMetres(1, "cusecs", 86400), 0.028316846592 * 86400);
  close(toCubicMetres(1, "cumecs", 86400), 86400);
  close(rainfallVolumeM3(1, 1), 1000);
  close(feetToMetres(10), 3.048);
  assert.throws(() => toCubicMetres(1, "cusecs"));
  assert.throws(() => toCubicMetres(1, "mm"));
});
test("quantity constraints preserve mass balance, spill and unpaid obligations", () => {
  const p = {
    storage: 0,
    inflow: 1,
    domestic: 3,
    agricultural: 4,
    industrial: 5,
    capacity: 10,
    reserve: 3,
    losses: 0.2,
    outstanding: 1,
  };
  const empty = balance(p);
  close(empty.remaining, 0);
  close(empty.outstanding, 0.47);
  close(empty.unmet, 12);
  close(empty.residual, 0);
  assert.ok(empty.emergency);
  const full = balance({ ...p, inflow: 100 });
  close(full.remaining, 10);
  close(full.spill, 49.8);
  close(full.residual, 0);
  const inherited = balance({ ...p, storage: 10, inflow: 0, losses: 0 });
  close(inherited.allocation, 0);
  close(inherited.interstateRelease, 1);
});
test("sector priorities affect the distribution of unmet demand", () => {
  const row = reference("drought", {
    inflow: 0,
    storage: 5,
    losses: 0,
    priority: ["domestic", "industrial", "agricultural"],
  });
  close(row.unmetBySector.domestic, 0);
  close(row.unmetBySector.industrial, 0);
  close(row.unmetBySector.agricultural, 4);
});
test("survey curves reject extrapolation and non-monotonic storage", () => {
  const curve = [
    { elevation: 10, storage: 2 },
    { elevation: 20, storage: 6 },
  ];
  close(interpolateCapacity(15, curve), 4);
  assert.throws(() => interpolateCapacity(22, curve));
  assert.throws(() =>
    interpolateCapacity(15, [curve[0], { elevation: 20, storage: 1 }]),
  );
  close(capacityAt(10, 45, 0.1), 44);
});
test("fifteen years of seeded history are isolated and reproducible", () => {
  const data = history();
  assert.equal(data.length, 180);
  assert.deepEqual(data, history());
  assert.ok(
    data.every(
      (r) =>
        r.classification === "synthetic" &&
        r.storage <= r.capacity &&
        r.storage >= 0,
    ),
  );
  const stats = seasonalStatistics(data);
  assert.equal(stats[0].count, 15);
  assert.equal(stats[0].missingPercent, 0);
  assert.ok(stats[6].mean > stats[0].mean);
  assert.ok(
    stats.every(
      (r) =>
        r.scenarios.normal >= r.scenarios.drought &&
        r.scenarios.wet >= r.scenarios.normal,
    ),
  );
  const gap = seasonalStatistics(data.filter((r) => r.date !== "2015-01-31"));
  close(gap[0].missingPercent, 100 / 15);
});
test("invalid, sparse, mixed or future-including input is rejected", () => {
  const rows = history();
  assert.throws(() => project({ months: 121 }));
  assert.throws(() => project({ scenario: "unknown" }));
  assert.throws(() => project({ months: 12 }, rows.slice(-20)));
  assert.throws(() => project({ start: "2020-01-01" }, rows));
  assert.throws(() => seasonalStatistics([rows[0], rows[0]]));
  assert.throws(() =>
    seasonalStatistics([rows[0], { ...rows[1], date: "2011-02-30" }]),
  );
  assert.throws(() =>
    seasonalStatistics([rows[0], { ...rows[1], classification: "verified" }]),
  );
});
test("120-step projection respects physical bounds, annual totals and leap days", () => {
  const { periods, annual, summary } = project();
  assert.equal(periods.length, 120);
  assert.equal(annual.length, 10);
  assert.equal(periods.find((r) => r.date === "2028-02-01").days, 29);
  for (const p of periods) {
    assert.ok(p.storage >= 0 && p.storage <= p.capacity + 1e-8);
    close(p.residual, 0);
  }
  close(
    summary.totalDemand,
    annual.reduce((t, r) => t + r.demand, 0),
  );
  assert.ok(summary.reliability >= 0 && summary.reliability <= 1);
});
test("lower inflow, growing demands and capacity loss change projected outcomes", () => {
  const normal = project(),
    drought = project({ scenario: "drought" }),
    growth = project({ growth: 0.08, industrial: 1 });
  assert.ok(drought.summary.totalUnmet >= normal.summary.totalUnmet);
  assert.ok(drought.summary.shortageMonths >= normal.summary.shortageMonths);
  assert.ok(growth.summary.totalDemand > normal.summary.totalDemand);
  assert.ok(
    project({ sedimentation: 0.4 }).periods.at(-1).capacity <
      normal.periods.at(-1).capacity,
  );
});
test("interventions rerun the same scenario and expose separately attributable effects", () => {
  const rows = interventions({ scenario: "drought", months: 60, leakage: 0.1 });
  assert.equal(rows.length, 8);
  assert.ok(
    rows.find((r) => r.name === "Domestic conservation").waterSaved > 0,
  );
  assert.ok(rows.find((r) => r.name === "Leakage reduction").waterSaved > 0);
  assert.ok(rows.find((r) => r.name === "Desilting").capacityGain > 0);
  close(rows.find((r) => r.name === "Desilting").waterSaved, 0);
});
test("multi-period policy candidates compare wet, normal and drought stresses", () => {
  const plans = comparePlans({ months: 12 });
  assert.equal(plans.length, 3);
  assert.equal(plans[0].outcomes.length, 3);
  assert.ok(
    plans[1].outcomes[2].reserveViolations <=
      plans[0].outcomes[2].reserveViolations,
  );
});
test("daily projections require current contiguous daily records relative to forecast start", () => {
  for (const days of [1, 7, 30])
    assert.equal(projectDaily({ days }).periods.length, days);
  const daily = demoDailyHistory();
  assert.throws(() => projectDaily({}, daily.slice(1)));
  assert.throws(() =>
    projectDaily({}, [{ ...daily[0], date: "2025-12-01" }, ...daily.slice(1)]),
  );
  assert.throws(() => projectDaily({}, history()));
});
