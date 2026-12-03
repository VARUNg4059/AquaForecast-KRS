/** Scenario volumes are TMC, rainfall is mm and demand rates are MLD. */
export const M3_PER_TMC = 28316846.592;
const DAY = 86400000;
const EPS = 1e-9;
const sectors = ["domestic", "agricultural", "industrial"];
const levels = { wet: 0.8, normal: 0.5, drought: 0.2, severe: 0.1 };
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
const iso = (date) => date.toISOString().slice(0, 10);
function number(value, key, lo = 0, hi = Infinity) {
  if (!Number.isFinite(value) || value < lo || value > hi)
    throw new RangeError("Invalid " + key);
  return value;
}
function count(value, key, hi) {
  if (!Number.isInteger(value)) throw new RangeError("Invalid " + key);
  return number(value, key, 1, hi);
}
function calendar(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new RangeError("Expected an ISO date");
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(+date) || iso(date) !== value)
    throw new RangeError("Invalid calendar date");
  return date;
}
export function toCubicMetres(value, unit, seconds) {
  const factors = { L: 0.001, ML: 1000, m3: 1, TMC: M3_PER_TMC };
  number(value, "volume or flow");
  if (Object.hasOwn(factors, unit)) return value * factors[unit];
  const rates = { MLD: 1000 / 86400, cumecs: 1, cusecs: 0.028316846592 };
  if (Object.hasOwn(rates, unit))
    return (
      value * rates[unit] * number(seconds, "period seconds", Number.MIN_VALUE)
    );
  throw new RangeError("Unsupported unit");
}
export function feetToMetres(feet) {
  return number(feet, "feet", -Infinity) * 0.3048;
}
export function rainfallVolumeM3(mm, areaKm2) {
  return number(mm, "rainfall mm") * number(areaKm2, "surface area") * 1000;
}
export function capacityAt(years, baseline, annualSediment, recovered = 0) {
  return Math.max(
    0,
    number(baseline, "baseline capacity") +
      number(recovered, "capacity gain") -
      number(years, "elapsed years") *
        number(annualSediment, "annual silt volume"),
  );
}
export function interpolateCapacity(elevation, curve) {
  number(elevation, "gauge elevation", -Infinity);
  if (!Array.isArray(curve) || curve.length < 2)
    throw new RangeError("Two or more survey points required");
  const points = curve
    .map((p) => ({
      elevation: number(p.elevation, "curve elevation", -Infinity),
      storage: number(p.storage, "curve storage"),
    }))
    .sort((a, b) => a.elevation - b.elevation);
  for (let i = 1; i < points.length; i++)
    if (
      points[i].elevation <= points[i - 1].elevation ||
      points[i].storage < points[i - 1].storage
    )
      throw new RangeError("Invalid survey curve");
  if (elevation < points[0].elevation || elevation > points.at(-1).elevation)
    throw new RangeError("Outside survey coverage");
  const i = Math.max(
      1,
      points.findIndex((p) => p.elevation >= elevation),
    ),
    a = points[i - 1],
    b = points[i];
  return (
    a.storage +
    ((b.storage - a.storage) * (elevation - a.elevation)) /
      (b.elevation - a.elevation)
  );
}
export function demandAt(
  years,
  { population = 2000000, growth = 0.03, lpcd = 135 } = {},
) {
  const projected =
    number(population, "population") *
    (1 + number(growth, "population growth", -0.99, 1)) **
      number(years, "projection years", 0, 200);
  return {
    population: projected,
    domesticMLD: (projected * number(lpcd, "daily litres per capita")) / 1e6,
  };
}
/** Releases are physically capped; unmet obligations persist across simulated steps. */
export function balance(p) {
  const {
    storage,
    inflow,
    capacity,
    reserve,
    domestic,
    agricultural,
    industrial,
    losses,
    allocationRate = 0.27,
    outstanding = 0,
    rain = 0,
    other = 0,
    priority = sectors,
  } = p;
  for (const [key, v] of Object.entries({
    storage,
    inflow,
    capacity,
    reserve,
    domestic,
    agricultural,
    industrial,
    losses,
    outstanding,
    rain,
    other,
  }))
    number(v, key);
  number(allocationRate, "allocation rate", 0, 1);
  if (
    !Array.isArray(priority) ||
    priority.length !== 3 ||
    new Set(priority).size !== 3 ||
    priority.some((s) => !sectors.includes(s))
  )
    throw new RangeError("Invalid sector priority");
  let available = storage + inflow + rain;
  const take = (request) => {
    const amount = Math.min(request, available);
    available -= amount;
    return amount;
  };
  const scheduled = p.policyMode === "schedule";
  if (scheduled && !p.policyReference?.trim())
    throw new RangeError(
      "Enter the publication reference for the KRS-specific schedule",
    );
  const allocation = scheduled
    ? number(p.scheduledRelease, "scheduled release")
    : inflow * allocationRate;
  const lost = take(losses),
    allocationDue = allocation + outstanding;
  const interstateRelease = take(allocationDue),
    otherRelease = take(other);
  const maximumWithdrawal = Math.max(0, available - reserve);
  const demand = domestic + agricultural + industrial;
  const delivered = {},
    unmetBySector = {};
  for (const s of priority) {
    delivered[s] = take(p[s]);
    unmetBySector[s] = p[s] - delivered[s];
  }
  const spill = Math.max(0, available - capacity),
    remaining = available - spill;
  const shortfall = Math.max(0, reserve - remaining),
    unmet = sectors.reduce((total, s) => total + unmetBySector[s], 0);
  const closingObligation = allocationDue - interstateRelease,
    recommended = Math.min(maximumWithdrawal, demand);
  const moderateMargin = number(
      p.moderateMargin ?? 0.1,
      "moderate margin",
      0,
      1,
    ),
    criticalDeficit = number(
      p.criticalDeficit ?? 0.3,
      "critical deficit",
      0,
      1,
    );
  const emergency =
    closingObligation > EPS ||
    maximumWithdrawal + EPS < domestic ||
    unmetBySector.domestic > EPS ||
    capacity + EPS < reserve;
  const risk =
    emergency || (shortfall > EPS && shortfall >= criticalDeficit * reserve)
      ? "Critical risk"
      : shortfall > EPS || unmet > EPS
        ? "High risk"
        : remaining < reserve * (1 + moderateMargin)
          ? "Moderate risk"
          : "Normal";
  const residual =
    storage +
    inflow +
    rain -
    lost -
    interstateRelease -
    otherRelease -
    (demand - unmet) -
    spill -
    remaining;
  return {
    storage,
    inflow,
    capacity,
    reserve,
    domestic,
    agricultural,
    industrial,
    losses: lost,
    allocation,
    demand,
    remaining,
    spill,
    shortfall,
    surplus: Math.max(0, remaining - reserve),
    unmet,
    unmetBySector,
    delivered,
    interstateRelease,
    outstanding: closingObligation,
    maximumWithdrawal,
    recommended,
    risk,
    emergency,
    residual,
  };
}
export function reference(scenario = "normal", overrides = {}) {
  const examples = { normal: 10, wet: 15, drought: 3, severe: 1 };
  if (!Object.hasOwn(examples, scenario))
    throw new RangeError("Unknown scenario");
  const result = balance({
    storage: 20,
    inflow: examples[scenario],
    capacity: 45,
    reserve: 15,
    domestic: 3,
    agricultural: 5,
    industrial: 1,
    losses: 1,
    ...overrides,
  });
  const explanation = result.emergency
    ? "The reserve and essential requirements cannot all be satisfied. Escalate for authorised review."
    : "With " +
      result.inflow.toFixed(2) +
      " TMC of inflow and " +
      result.interstateRelease.toFixed(2) +
      " TMC of interstate releases, up to " +
      result.maximumWithdrawal.toFixed(2) +
      " TMC is available locally while retaining the reserve.";
  return { ...result, scenario, explanation };
}
function quantile(sorted, q) {
  const idx = (sorted.length - 1) * q,
    left = Math.floor(idx);
  return sorted[left] + (sorted[Math.ceil(idx)] - sorted[left]) * (idx - left);
}
export function seasonalStatistics(records, quantiles = levels) {
  if (!Array.isArray(records) || !records.length)
    throw new RangeError("Historical records required");
  if (new Set(records.map((r) => r.classification ?? "imported")).size !== 1)
    throw new RangeError("Mixed data classifications");
  for (const key of Object.keys(levels))
    number(quantiles[key], "scenario quantile", 0, 1);
  if (!(
    quantiles.severe <= quantiles.drought &&
    quantiles.drought <= quantiles.normal &&
    quantiles.normal <= quantiles.wet
  ))
    throw new RangeError("Scenario quantiles out of order");
  const dates = new Set(),
    groups = Array.from({ length: 12 }, () => []),
    times = [];
  for (const row of records) {
    const date = calendar(row.date);
    if (row.resolution && row.resolution !== "monthly")
      throw new RangeError("Monthly inflow totals required");
    const key = row.date.slice(0, 7);
    if (dates.has(key)) throw new RangeError("Duplicate monthly record");
    dates.add(key);
    times.push(date.getUTCFullYear() * 12 + date.getUTCMonth());
    if (row.inflow != null)
      groups[date.getUTCMonth()].push(number(row.inflow, "historical inflow"));
  }
  const start = Math.min(...times),
    end = Math.max(...times);
  return groups.map((values, m) => {
    values.sort((a, b) => a - b);
    const n = values.length,
      first = start + ((m - (start % 12) + 12) % 12),
      expected = Math.max(0, 1 + Math.floor((end - first) / 12));
    const mean = n ? values.reduce((a, b) => a + b, 0) / n : null;
    return {
      month: m + 1,
      count: n,
      missingPercent: expected ? (100 * (expected - n)) / expected : null,
      mean,
      median: n ? quantile(values, 0.5) : null,
      min: values[0] ?? null,
      max: values.at(-1) ?? null,
      std: n
        ? Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / n)
        : null,
      scenarios: Object.fromEntries(
        Object.keys(levels).map((k) => [
          k,
          n ? quantile(values, quantiles[k]) : null,
        ]),
      ),
    };
  });
}
/** Fixed-seed, fictional monthly observations from 2011–2025 inclusive. */
export function history() {
  let seed = 901420,
    storage = 24;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const seasonal = [1.3, 1.1, 0.9, 1.5, 3.1, 9, 21, 17, 10, 7, 3.9, 2.1],
    records = [];
  for (let y = 0; y < 15; y++) {
    const climate = y % 5 === 2 ? "drought" : y % 5 === 0 ? "wet" : "normal";
    for (let m = 0; m < 12; m++) {
      const inflow =
        seasonal[m] *
        { wet: 1.35, normal: 1, drought: 0.56 }[climate] *
        (0.8 + 0.4 * random());
      const rainfall = inflow * (9 + 5 * random()),
        population = demandAt(y + m / 12).population;
      const result = balance({
        storage,
        inflow,
        capacity: 45 - 0.05 * (y + m / 12),
        reserve: 15,
        losses: 0.3,
        domestic: (0.29 * population) / 2e6,
        agricultural: 2.8 + random(),
        industrial: 0.45 * 1.02 ** y,
      });
      storage = result.remaining;
      records.push({
        date: iso(new Date(Date.UTC(2011 + y, m + 1, 0))),
        resolution: "monthly",
        inflow,
        rainfall,
        storage,
        population,
        industrial: result.industrial,
        agricultural: result.agricultural,
        allocation: result.allocation,
        capacity: result.capacity,
        outflow:
          result.interstateRelease +
          result.demand -
          result.unmet +
          result.spill,
        climate,
        classification: "synthetic",
        source: "AquaForecast deterministic demonstration",
        volumeUnit: "TMC",
        rainfallUnit: "mm",
      });
    }
  }
  return records;
}
const seasonalFarm = [
  0.85, 0.9, 1.1, 1.3, 1.25, 0.95, 0.75, 0.7, 0.85, 1.05, 1.2, 1.1,
];
export function project(options = {}, records = history()) {
  const {
    months = 120,
    scenario = "normal",
    storage = 20,
    reserve = 15,
    capacity = 45,
    sedimentation = 0.05,
    allocationRate = 0.27,
    losses = 0.5,
    industrial = 0.65,
    agricultural = 4,
    industrialGrowth = 0.02,
    conservation = 0,
    recycling = 0,
    efficiency = 1,
    cropFactor = 1,
    leakage = 0,
    supplement = 0,
    harvest = 0,
    capacityGain = 0,
    outstanding = 0,
  } = options;
  count(months, "months", 120);
  if (!Object.hasOwn(levels, scenario))
    throw new RangeError("Unknown scenario");
  for (const [key, val] of Object.entries({
    losses,
    industrial,
    agricultural,
    cropFactor,
    supplement,
    harvest,
    outstanding,
  }))
    number(val, key);
  number(conservation, "conservation", 0, 1);
  number(recycling, "recycling", 0, 1);
  number(efficiency, "irrigation efficiency", 0.01, 1);
  number(leakage, "leakage", 0, 0.99);
  number(industrialGrowth, "industry growth", -0.99, 1);
  const stats = seasonalStatistics(records, options.quantiles);
  const latest = calendar(
    records
      .map((r) => r.date)
      .sort()
      .at(-1),
  );
  const first = options.start
    ? calendar(options.start)
    : new Date(Date.UTC(latest.getUTCFullYear(), latest.getUTCMonth() + 1, 1));
  if (first.getUTCDate() !== 1 || latest >= first)
    throw new RangeError(
      "Forecast must start on a month boundary after historical coverage",
    );
  let current = storage,
    obligation = outstanding;
  const periods = [];
  for (let i = 0; i < months; i++) {
    const date = new Date(
        Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1),
      ),
      m = date.getUTCMonth();
    const days = new Date(
        Date.UTC(date.getUTCFullYear(), m + 1, 0),
      ).getUTCDate(),
      years = i / 12,
      pop = demandAt(years, options);
    const inflow = stats[m].scenarios[scenario];
    if (stats[m].count < 3 || inflow === null)
      throw new RangeError(
        "Insufficient data: three monthly inflow totals per forecast calendar month required",
      );
    const plannedDomestic =
      (((pop.domesticMLD * days * 1000) / M3_PER_TMC) * (1 - conservation)) /
      (1 - leakage);
    const result = balance({
      policyMode: options.policyMode,
      policyReference: options.policyReference,
      scheduledRelease: options.schedule?.[iso(date).slice(0, 7)],
      storage: current,
      inflow,
      rain: harvest,
      capacity: capacityAt((i + 1) / 12, capacity, sedimentation, capacityGain),
      reserve,
      domestic: Math.max(0, plannedDomestic - supplement),
      industrial:
        industrial * (1 + industrialGrowth) ** years * (1 - recycling),
      agricultural: (agricultural * seasonalFarm[m] * cropFactor) / efficiency,
      losses,
      allocationRate,
      outstanding: obligation,
      priority: options.priority,
      moderateMargin: options.moderateMargin,
      criticalDeficit: options.criticalDeficit,
    });
    current = result.remaining;
    obligation = result.outstanding;
    periods.push({
      ...result,
      openingStorage: result.storage,
      date: iso(date),
      storage: current,
      population: pop.population,
      domesticMLD: pop.domesticMLD,
      days,
    });
  }
  const years = [...new Set(periods.map((r) => r.date.slice(0, 4)))];
  const annual = years.map((year) => {
    const rows = periods.filter((r) => r.date.startsWith(year));
    return {
      year: Number(year),
      storage: rows.at(-1).storage,
      inflow: sum(rows, "inflow"),
      demand: sum(rows, "demand"),
      unmet: sum(rows, "unmet"),
      shortageMonths: rows.filter(
        (r) => r.unmet > EPS || r.shortfall > EPS || r.outstanding > EPS,
      ).length,
    };
  });
  const shortages = periods.filter(
    (r) => r.unmet > EPS || r.shortfall > EPS || r.outstanding > EPS,
  );
  const summary = {
    earliestShortage: shortages[0]?.date ?? null,
    shortageMonths: shortages.length,
    totalUnmet: sum(periods, "unmet"),
    reliability: 1 - shortages.length / months,
    finalStorage: current,
    finalOutstanding: obligation,
    reserveViolations: periods.filter((r) => r.shortfall > EPS).length,
    totalDemand: sum(periods, "demand"),
    totalSpill: sum(periods, "spill"),
  };
  return {
    periods,
    annual,
    summary,
    assumptions: {
      ...options,
      scenario,
      start: iso(first),
      months,
      allocationRate,
      reserve,
      capacity,
      sedimentation,
      source: records[0].classification ?? "imported",
    },
  };
}

/** Persistence baseline using seven consecutive daily inflow totals, never monthly data. */
export function projectDaily(
  options = {},
  records = demoDailyHistory(),
  monthlyPlan,
) {
  const days = count(options.days ?? 7, "days", 30);
  if (!Array.isArray(records) || records.length < 7)
    throw new RangeError("Seven consecutive daily records required");
  const recent = records
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-7);
  if (new Set(recent.map((r) => r.classification ?? "imported")).size !== 1)
    throw new RangeError("Mixed data classifications");
  const totals = recent
    .map((r, i) => {
      const d = calendar(r.date);
      if (
        r.resolution !== "daily" ||
        (i && +d - +calendar(recent[i - 1].date) !== DAY)
      )
        throw new RangeError("Seven consecutive daily inflow totals required");
      return number(r.inflow, "daily inflow");
    })
    .sort((a, b) => a - b);
  const latest = recent.at(-1),
    start = calendar(latest.date),
    scenario = options.scenario ?? "normal";
  if (!Object.hasOwn(levels, scenario))
    throw new RangeError("Unknown scenario");
  let storage = options.storage ?? latest.storage,
    outstanding = options.outstanding ?? 0;
  const inflow = quantile(totals, levels[scenario]),
    periods = [];
  for (let i = 1; i <= days; i++) {
    const date = iso(new Date(+start + i * DAY));
    const month = monthlyPlan?.find(
      (p) => p.date.slice(0, 7) === date.slice(0, 7),
    );
    if (monthlyPlan && !month)
      throw new RangeError("Daily forecast falls outside the planning horizon");
    const r = balance({
      storage,
      outstanding,
      inflow,
      reserve: options.reserve ?? 15,
      capacity: options.capacity ?? 45,
      domestic:
        options.domestic ??
        (demandAt(0, options).domesticMLD * 1000) / M3_PER_TMC,
      agricultural: options.agricultural ?? 0.13,
      industrial: options.industrial ?? 0.02,
      losses: options.losses ?? 0.016,
      allocationRate: options.allocationRate ?? 0.27,
      ...(month && {
        capacity: month.capacity,
        domestic: month.domestic / month.days,
        industrial: month.industrial / month.days,
        agricultural: month.agricultural / month.days,
        losses: (options.losses ?? 0.5) / month.days,
        policyMode: options.policyMode,
        policyReference: options.policyReference,
        scheduledRelease: month.allocation / month.days,
      }),
    });
    storage = r.remaining;
    outstanding = r.outstanding;
    periods.push({
      ...r,
      openingStorage: r.storage,
      storage,
      date,
    });
  }
  return {
    periods,
    source: latest.classification ?? "imported",
    method: "Recent seven-day inflow persistence",
    asOf: latest.date,
  };
}
export function demoDailyHistory() {
  return [0.12, 0.15, 0.11, 0.09, 0.13, 0.16, 0.14].map((inflow, i) => ({
    date: iso(new Date(Date.UTC(2025, 11, 25 + i))),
    inflow,
    storage: 20,
    resolution: "daily",
    classification: "synthetic",
  }));
}

/** Compare discretionary policies against the same scenario forcings, preserving domestic priority. */
export function comparePlans(options = {}, records = history()) {
  const scenarios = ["wet", "normal", "drought"];
  const candidates = [
    { name: "Requested demand", fraction: 1 },
    { name: "Reserve-aware withdrawals", fraction: 1 },
    { name: "Reduce discretionary demand 20%", fraction: 0.8 },
  ];
  return candidates.map((plan, index) => {
    const outcomes = scenarios.map((scenario) => {
      const { periods } = project({ ...options, scenario }, records);
      let storage = periods[0].openingStorage,
        outstanding = options.outstanding ?? 0;
      // Backward pass reserves enough carryover for later essential demand under this scenario.
      let required = options.reserve ?? 15;
      const carryover = Array(periods.length);
      for (let t = periods.length - 1; t >= 0; t--) {
        const p = periods[t];
        carryover[t] = required;
        required = Math.max(
          p.reserve,
          required +
            p.domestic +
            (options.losses ?? 0.5) +
            p.allocation -
            p.inflow -
            (options.harvest ?? 0),
        );
      }
      const steps = periods.map((p, t) => {
        const inputs = {
          ...p,
          policyMode: options.policyMode,
          policyReference: options.policyReference,
          scheduledRelease: p.allocation,
          storage,
          outstanding,
          rain: options.harvest ?? 0,
          losses: options.losses ?? 0.5,
          allocationRate: options.allocationRate ?? 0.27,
          priority: options.priority,
        };
        let factor = plan.fraction;
        if (index === 1) {
          const available = balance({
            ...inputs,
            reserve: carryover[t],
          }).maximumWithdrawal;
          factor = Math.min(
            1,
            Math.max(0, available - p.domestic) /
              (p.agricultural + p.industrial || 1),
          );
        }
        const r = balance({
          ...inputs,
          industrial: p.industrial * factor,
          agricultural: p.agricultural * factor,
        });
        storage = r.remaining;
        outstanding = r.outstanding;
        return { ...r, shortageToFullRequest: p.demand - (r.demand - r.unmet) };
      });
      return {
        scenario,
        firstWithdrawal: steps[0].demand - steps[0].unmet,
        shortageToFullRequest: sum(steps, "shortageToFullRequest"),
        essentialShortfall: steps.reduce(
          (t, r) => t + r.unmetBySector.domestic,
          0,
        ),
        reserveViolations: steps.filter((r) => r.shortfall > EPS).length,
        allocationViolations: steps.filter((r) => r.outstanding > EPS).length,
        spill: sum(steps, "spill"),
        finalStorage: storage,
      };
    });
    return {
      name: plan.name,
      outcomes,
      feasible: outcomes.every(
        (r) =>
          !r.reserveViolations &&
          !r.allocationViolations &&
          r.essentialShortfall < EPS,
      ),
    };
  });
}
export function interventions(options = {}, records = history()) {
  const baseline = project(options, records);
  const actions = [
    [
      "Domestic conservation",
      { conservation: Math.max(options.conservation ?? 0, 0.15) },
    ],
    ["Leakage reduction", { leakage: (options.leakage ?? 0) * 0.5 }],
    [
      "Efficient irrigation",
      { agricultural: (options.agricultural ?? 4) * 0.8 },
    ],
    [
      "Industrial recycling",
      { recycling: Math.max(options.recycling ?? 0, 0.3) },
    ],
    ["Desilting", { capacityGain: (options.capacityGain ?? 0) + 1 }],
    ["Rainwater harvesting", { harvest: (options.harvest ?? 0) + 0.1 }],
    ["Alternative supplies", { supplement: (options.supplement ?? 0) + 0.1 }],
    ["Additional storage", { capacityGain: (options.capacityGain ?? 0) + 3 }],
  ];
  return actions.map(([name, changes]) => {
    const result = project({ ...options, ...changes }, records),
      before = baseline.summary,
      after = result.summary;
    return {
      name,
      changes,
      waterSaved: before.totalDemand - after.totalDemand,
      capacityGain:
        (changes.capacityGain ?? options.capacityGain ?? 0) -
        (options.capacityGain ?? 0),
      reducedShortageMonths: before.shortageMonths - after.shortageMonths,
      reserveViolationsAvoided:
        before.reserveViolations - after.reserveViolations,
      unmetReduction: before.totalUnmet - after.totalUnmet,
      finalStorageChange: after.finalStorage - before.finalStorage,
      before,
      after,
    };
  });
}
