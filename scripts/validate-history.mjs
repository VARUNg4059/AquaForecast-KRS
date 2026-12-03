import { readFile } from "node:fs/promises";
import { parseImport } from "../lib/sources.mjs";
import { project } from "../lib/model.mjs";
const [filename, citation] = process.argv.slice(2);
if (!filename || !citation)
  throw Error(
    'Usage: npm run validate:history -- monthly.csv "Verified dataset citation"',
  );
const imported = await parseImport(
  await readFile(filename),
  filename,
  citation,
);
const rows = imported
  .map((r) => ({ ...r, storage: r.storageTmc, inflow: r.inflowTmc }))
  .sort((a, b) => a.date.localeCompare(b.date));
if (rows.length < 48)
  throw Error("Provide at least four complete chronological years");
for (let i = 1; i < rows.length; i++) {
  const month = (r) =>
    Number(r.date.slice(0, 4)) * 12 + Number(r.date.slice(5, 7));
  if (month(rows[i]) !== month(rows[i - 1]) + 1)
    throw Error(
      "Continuous monthly observations required; report and resolve missing months first",
    );
}
const split = Math.max(36, Math.floor(rows.length * 0.8)),
  train = rows.slice(0, split),
  actual = rows.slice(split);
if (actual.length > 120) throw Error("Evaluation horizon exceeds 120 months");
const model = project(
  { storage: train.at(-1).storage, months: actual.length, scenario: "normal" },
  train,
);
function metrics(errors) {
  if (!errors.length) return null;
  return {
    months: errors.length,
    MAE: errors.reduce((s, x) => s + Math.abs(x), 0) / errors.length,
    RMSE: Math.sqrt(errors.reduce((s, x) => s + x * x, 0) / errors.length),
  };
}
const errors = actual.map((r, i) => {
  const season = train.filter((x) => x.date.slice(5, 7) === r.date.slice(5, 7)),
    average = season.reduce((s, x) => s + x.inflow, 0) / season.length;
  return {
    inflow: model.periods[i].inflow - r.inflow,
    storage: model.periods[i].storage - r.storage,
    baseline: average - r.inflow,
  };
});
console.log(
  JSON.stringify(
    {
      citation,
      classification: "User-supplied evaluation dataset",
      train: [train[0].date, train.at(-1).date],
      evaluation: [actual[0].date, actual.at(-1).date],
      missingMonths: 0,
      units: "TMC",
      inflow: metrics(errors.map((e) => e.inflow)),
      seasonalMeanBaseline: metrics(errors.map((e) => e.baseline)),
      storage: metrics(errors.map((e) => e.storage)),
      assumptions: model.assumptions,
      limitation:
        "Verify source, units, demand, losses and historic release policies before interpreting errors.",
    },
    null,
    2,
  ),
);
