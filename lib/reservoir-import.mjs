import { unzipSync, strFromU8 } from "fflate";
import { XMLParser } from "fast-xml-parser";
const headers = ["date", "storageTmc", "inflowTmc", "rainfallMm"];
function csv(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n")) {
      row.push(field.trim());
      field = "";
      if (c === "\n") {
        rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw Error("Unterminated CSV field");
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
const array = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
function spreadsheet(buffer) {
  let total = 0;
  const files = unzipSync(buffer, {
    filter(f) {
      if (!/^xl\/(worksheets\/sheet\d+|sharedStrings)\.xml$/.test(f.name))
        return false;
      total += f.originalSize;
      if (total > 8e6) throw Error("Workbook expands beyond 8 MB");
      return true;
    },
  });
  const sheets = Object.keys(files).filter((k) => k.includes("worksheets/"));
  if (sheets.length !== 1) throw Error("Use one worksheet per import");
  const parser = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
    processEntities: false,
  });
  function read(k) {
    const s = strFromU8(files[k]);
    if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw Error("Unsupported workbook XML");
    return parser.parse(s);
  }
  const strings = files["xl/sharedStrings.xml"]
    ? array(read("xl/sharedStrings.xml").sst?.si).map(
        (s) =>
          s.t ??
          array(s.r)
            .map((r) => r.t)
            .join(""),
      )
    : [];
  return array(read(sheets[0]).worksheet?.sheetData?.row).map((row) => {
    const out = [];
    for (const cell of array(row.c)) {
      const match = /^([A-D])\d+$/.exec(cell["@_r"]);
      if (!match || cell.f !== undefined)
        throw Error("Use four columns of plain values");
      out[match[1].charCodeAt(0) - 65] = String(
        cell["@_t"] === "s"
          ? strings[Number(cell.v)]
          : cell["@_t"] === "inlineStr"
            ? cell.is?.t
            : (cell.v ?? ""),
      );
    }
    return out;
  });
}
export function parseImport(buffer, filename, source) {
  if (!buffer.length || buffer.length > 2e6)
    throw Error("Choose a nonempty file under 2 MB");
  if (typeof source !== "string" || !source.trim())
    throw Error("Dataset provenance is required");
  const rows = /\.csv$/i.test(filename)
    ? csv(buffer.toString("utf8").replace(/^\uFEFF/, ""))
    : /\.xlsx$/i.test(filename)
      ? spreadsheet(buffer)
      : null;
  if (!rows || rows.length < 2 || rows.length > 3001)
    throw Error("Use a CSV or XLSX with 1 to 3000 monthly rows");
  if (rows[0].join(",") !== headers.join(","))
    throw Error("Expected columns " + headers.join(","));
  const seen = new Set(),
    retrievedAt = new Date().toISOString();
  return rows.slice(1).map((r, i) => {
    const [date, ...values] = r;
    if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(date) || seen.has(date))
      throw Error("Invalid or repeated month at row " + (i + 2));
    seen.add(date);
    if (
      values.length !== 3 ||
      values.some(
        (v) =>
          typeof v !== "string" ||
          !/^\d+(\.\d+)?([eE][+-]?\d+)?$/.test(v) ||
          !Number.isFinite(+v),
      )
    )
      throw Error("Invalid monthly volume or rainfall at row " + (i + 2));
    return {
      date,
      storageTmc: +values[0],
      inflowTmc: +values[1],
      rainfallMm: +values[2],
      source,
      classification: "imported",
      resolution: "monthly",
      retrievedAt,
    };
  });
}
