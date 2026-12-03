// Transcribed from the KRS "Live storage ... in TMC" entries in the CWMA meeting material.
const bulletin =
  "https://mowr.nic.in/core/Circulars/2026/Pen.%20River_09-03-2026_2.pdf#page=21";
export const profileObservations = [
  ["2025-01-01", 44.325],
  ["2025-01-04", 44.367],
  ["2026-01-01", 43.47],
  ["2026-01-04", 43.306],
].map(([date, storageTmc]) => ({
  date,
  storageTmc,
  reservoir: "Krishna Raja Sagara",
  unit: "TMC",
  resolution: "dated observation",
  classification: "official historical",
  source: bulletin,
}));
