import {
  history,
  reference,
  project,
  projectDaily,
  interventions,
} from "./model.mjs";
import { list } from "./store.mjs";
export const scenarios = ["normal", "drought", "wet", "severe drought"];
export const profile = {
  name: "Krishna Raja Sagara",
  river: "Cauvery",
  district: "Mandya, Karnataka",
  lat: 12.42444,
  lon: 76.57194,
  gross: 49.452,
  designLive: 1275.38 / 28.316846592,
  frl: 124.8,
  catchment: 10620,
  register:
    "https://dharma.cwc.gov.in/dharma/public/uploads/front_upload_file/174860534186541140.pdf#page=29",
  gaugeSource: "https://www.tnagrisnet.tn.gov.in/home/reservoir/",
  catchmentSource:
    "https://www.cwc.gov.in/sites/default/files/compendium1122020.pdf#page=171",
};
export async function records(mode) {
  if (mode === "demo") return history();
  if (mode !== "planning") return [];
  return (await list("history", mode)).map((r) => ({
    ...r,
    storage: r.storageTmc,
    inflow: r.inflowTmc,
    rainfall: r.rainfallMm,
  }));
}
export async function calculate(input, mode, days) {
  if (!["planning", "demo"].includes(mode))
    throw Error("Choose a reservoir planning dataset");
  if (days !== undefined && (mode !== "demo" || ![1, 7, 30].includes(days)))
    throw Error(
      "Daily horizons require the demo daily dataset and 1, 7 or 30 days",
    );
  const hist = await records(mode);
  if (!hist.length) throw Error("Import monthly reservoir records first");
  const o = { ...input };
  if (mode === "planning") {
    o.storage = hist.at(-1).storage;
  }
  const scenario = o.scenario || "normal";
  const projection = project(o, hist),
    last = hist.at(-1);
  if (days !== undefined) {
    const daily = projectDaily({ ...o, days }, undefined, projection.periods);
    return {
      mode,
      resolution: "daily",
      source: "Synthetic demonstration",
      asOf: daily.asOf,
      options: { ...o, days },
      projection: daily,
    };
  }
  if (mode === "planning" && o.inflow == null)
    o.inflow = projection.periods[0].inflow;
  return {
    mode,
    resolution: "monthly",
    source:
      mode === "demo" ? "Synthetic demonstration" : "Imported monthly records",
    asOf: last.date,
    options: o,
    reference: reference(scenario, o),
    projection,
  };
}
export { interventions };
