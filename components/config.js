import {
  LayoutDashboard,
  RadioTower,
  MapPinned,
  ChartNoAxesCombined,
  ChartSpline,
  Scale,
  UsersRound,
  SlidersHorizontal,
  GitPullRequest,
  Layers,
  Leaf,
  Database,
  FileText,
  Settings,
} from "lucide-react";
export const groups = [
  [
    "WORKSPACE",
    [
      ["dashboard", "Executive dashboard", LayoutDashboard],
      ["monitoring", "Sensor monitoring", RadioTower],
      ["reservoir", "Reservoir profile", MapPinned],
      ["historical", "Historical analytics", ChartNoAxesCombined],
    ],
  ],
  [
    "DECISION SUPPORT",
    [
      ["forecast", "Water forecast", ChartSpline],
      ["allocation", "Interstate allocation", Scale],
      ["demand", "Water demand", UsersRound],
      ["simulator", "Drought simulator", SlidersHorizontal],
      ["optimiser", "Release optimiser", GitPullRequest],
      ["sedimentation", "Sedimentation", Layers],
      ["interventions", "Intervention planner", Leaf],
    ],
  ],
  [
    "ADMINISTRATION",
    [
      ["data-sources", "Data source centre", Database],
      ["reports", "Advisory reports", FileText],
      ["settings", "Settings", Settings],
    ],
  ],
];
export const pages = Object.fromEntries(
  groups.flatMap(([, links]) => links.map(([id, label]) => [id, label])),
);
export const guide = [
  [
    "reservoir",
    "Introduce the Cauvery basin and the original two-million-person service assumption.",
  ],
  ["monitoring", "Inspect the latest simulated tank reading."],
  ["allocation", "A controlled 10 L fill accrues 2.70 L and leaves 7.30 L."],
  [
    "simulator",
    "Normal inflow leaves 17.30 TMC after the requested withdrawal.",
  ],
  [
    "optimiser",
    "Drought inflow leaves 12.19 TMC. Compare the reserve-safe withdrawal.",
  ],
  ["demand", "Explore ten years of population and demand growth."],
  ["interventions", "Compare capacity recovery and demand reduction."],
  ["reports", "Export a dated advisory with assumptions and provenance."],
];
export const base = {
  storage: 20,
  reserve: 15,
  capacity: 45,
  allocationRate: 0.27,
  losses: 1,
  domestic: 3,
  agricultural: 5,
  industrial: 1,
  months: 120,
  scenario: "normal",
};
export const num = (n, d = 2) =>
  Number.isFinite(n)
    ? n.toLocaleString("en-IN", {
        maximumFractionDigits: d,
        minimumFractionDigits: d,
      })
    : "—";
