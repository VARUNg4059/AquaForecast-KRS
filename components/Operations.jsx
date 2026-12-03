"use client";
import { useState, useEffect } from "react";
import { Download, FileUp, MapPin } from "lucide-react";
import { Panel, Table, Fields } from "./Controls";
import { num } from "./config";
import BasinMap from "./BasinMap";
async function request(path, token, body) {
  const r = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + token,
      ...(body && !(body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
    },
    body: body
      ? body instanceof FormData
        ? body
        : JSON.stringify(body)
      : undefined,
  });
  const v = await r.json();
  if (!r.ok) throw Error(v.error || "Request failed");
  return v;
}
function download(name, text, type) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([text], { type }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export default function Operations({
  page,
  mode,
  o,
  set,
  token,
  setToken,
  ref,
  proj,
  hist,
  source,
  msg,
  go,
  refresh,
  reload,
  reset,
}) {
  const [data, fetched] = useState(null),
    [error, fail] = useState(""),
    [busy, working] = useState(false),
    [weather, setWeather] = useState(null),
    [cal, C] = useState({
      lengthCm: 40,
      breadthCm: 25,
      usableHeightCm: 30,
      mountCm: 30,
    }),
    [file, F] = useState(null),
    [label, L] = useState(""),
    [amount, A] = useState(10),
    [kind, K] = useState("fill"),
    [reference, R] = useState(""),
    [displaced, D] = useState(0);
  useEffect(() => {
    let alive = true;
    fetched(null);
    fail("");
    const q = "?mode=" + mode;
    async function read() {
      try {
        let d = null;
        if (page === "data-sources") {
          const [sources, forecast] = await Promise.all([
            request("data/sources", token),
            request("weather/forecast", token),
          ]);
          d = sources;
          if (alive) setWeather(forecast);
        }
        if (page === "reservoir") d = await request("reservoirs/krs", token);
        if (page === "monitoring" && mode !== "planning") {
          const [s, h] = await Promise.all([
            request("iot/status" + q, token),
            request("iot/history" + q, token),
          ]);
          d = { ...s, ...h };
        }
        if (page === "allocation")
          d = await request("allocation/ledger" + q, token);
        if (alive) {
          fetched(d);
          fail("");
        }
      } catch (e) {
        if (alive) fail(e.message);
      }
    }
    read();
    const t = page === "monitoring" ? setInterval(read, 5000) : null;
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [page, mode, token, refresh]);
  async function act(fn) {
    working(true);
    fail("");
    try {
      await fn();
      reload((t) => t + 1);
    } catch (e) {
      fail(e.message);
    } finally {
      working(false);
    }
  }
  const send = (p, b) => request(p, token, { mode, ...b }),
    latest = data?.readings?.[0],
    auth = (
      <label>
        Operator credential
        <input
          type="password"
          autoComplete="off"
          placeholder="Session only"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
      </label>
    );
  async function report(format) {
    const r = await send("reports/generate", { options: o }),
      v = r.reference,
      s = r.projection.summary;
    if (format === "csv") {
      const fields = [
        "date",
        "openingStorage",
        "inflow",
        "allocation",
        "interstateRelease",
        "demand",
        "storage",
        "reserve",
        "shortfall",
        "unmet",
        "spill",
        "residual",
      ];
      download(
        "aquaforecast-advisory.csv",
        [
          ["source", "generated", ...fields].join(","),
          ...r.projection.periods.map((p) =>
            [r.source, r.generated, ...fields.map((k) => p[k])].join(","),
          ),
        ].join("\r\n"),
        "text/csv",
      );
      return;
    }
    const { jsPDF } = await import("jspdf"),
      doc = new jsPDF();
    let y = 20;
    const add = (str, size = 11) => {
      doc.setFontSize(size);
      for (const line of doc.splitTextToSize(str, 175)) {
        if (y > 276) {
          doc.addPage();
          y = 20;
        }
        doc.text(line, 17, y);
        y += size * 0.46 + 2;
      }
      y += 2;
    };
    add("AquaForecast | Reservoir advisory", 20);
    add("Krishna Raja Sagara - Cauvery basin");
    add(r.generated + " | " + r.source);
    add(
      "Input records: " +
        hist.length +
        " monthly observations, " +
        hist[0].date +
        " through " +
        hist.at(-1).date,
    );
    add(
      "Scenario: " +
        o.scenario +
        " | Horizon: " +
        o.months +
        " months from " +
        r.projection.periods[0].date,
    );
    add("One-period release assessment", 15);
    add(
      "Opening storage " +
        num(v.storage) +
        " TMC. Inflow " +
        num(v.inflow) +
        " TMC. Local demand " +
        num(v.demand) +
        " TMC. Projected interstate obligation " +
        num(v.allocation) +
        " TMC. Closing storage " +
        num(v.remaining) +
        " TMC. Reserve " +
        num(v.reserve) +
        " TMC. Reserve shortfall " +
        num(v.shortfall) +
        " TMC.",
    );
    add(
      "Recommended local withdrawal " +
        num(v.recommended) +
        " TMC. " +
        v.explanation,
    );
    add("Monthly simulation", 15);
    add(
      "Closing storage " +
        num(s.finalStorage) +
        " TMC. Shortage months " +
        s.shortageMonths +
        ". Earliest shortage " +
        (s.earliestShortage || "none") +
        ". Total unmet demand " +
        num(s.totalUnmet) +
        " TMC.",
    );
    add("Interventions", 15);
    r.interventions.forEach((i) =>
      add(
        i.name +
          " | " +
          num(i.unmetReduction) +
          " TMC unmet demand avoided; " +
          i.reducedShortageMonths +
          " shortage months avoided.",
      ),
    );
    add("Assumptions and limitations", 15);
    add(JSON.stringify(r.projection.assumptions));
    add(
      "Seasonal inflow quantiles and case demand growth are scenario assumptions. Historical KRS forecast validation is pending. The prototype percentage is not a verified interstate schedule. Authorised review required.",
    );
    r.sources.forEach((url) => add(url));
    doc.save("aquaforecast-advisory.pdf");
  }
  return (
    <>
      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}
      {busy && (
        <div className="notice" role="status">
          Processing request…
        </div>
      )}
      {page === "reservoir" && data && (
        <>
          <Panel title={data.name} note="Reservoir profile · Karnataka">
            <div className="stats">
              {[
                ["River", data.river],
                ["Design live capacity", num(data.designLive) + " TMC"],
                ["Gross capacity", num(data.gross) + " TMC"],
                ["Full gauge level", data.frl + " ft"],
              ].map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <b>{v}</b>
                </div>
              ))}
            </div>
            <p>
              Catchment area {num(data.catchment, 0)} km². Gauge elevation uses
              the reservoir gauge datum. Updated usable storage requires a
              capacity survey.
            </p>
            <p>
              On 4 January 2026, the published live storage was 43.306 TMC. This
              is a dated observation. Current verified gauge, storage and
              discharge observations are unavailable.
            </p>
            <a href="https://mowr.nic.in/core/Circulars/2026/Pen.%20River_09-03-2026_2.pdf#page=21">
              Official historical storage bulletin
            </a>
            <Table
              cols={[
                "Observation date",
                "Reported live storage (TMC)",
                "Provenance",
              ]}
              rows={(data.observations || []).map((row) => [
                row.date,
                num(row.storageTmc, 3),
                row.classification,
              ])}
            />
            <div className="actions">
              <a href={data.register}>CWC dam register</a>
              <a href={data.gaugeSource}>Reservoir gauge reference</a>
              <a href={data.catchmentSource}>CWC catchment reference</a>
            </div>
          </Panel>
          <Panel title="Reservoir location" note={data.district}>
            <BasinMap />
            <p>
              <MapPin size={15} /> {data.lat}° N, {data.lon}° E ·{" "}
              <a href="https://www.openstreetmap.org/?mlat=12.42444&mlon=76.57194#map=13/12.42444/76.57194">
                View on OpenStreetMap
              </a>
            </p>
          </Panel>
        </>
      )}
      {page === "settings" && (
        <>
          <Panel title="Planning defaults" note="Saved on this browser">
            <Fields
              options={o}
              set={set}
              fields={[
                ["reserve", "Minimum reserve (TMC)", 15],
                [
                  "allocationRate",
                  "Prototype allocation fraction",
                  0.27,
                  0,
                  1,
                  0.01,
                ],
                ["capacity", "Usable capacity (TMC)", 45, 1, 100],
                ["outstanding", "Opening commitment (TMC)", 0],
              ]}
            />
            <button
              onClick={() => {
                reset();
                msg("Reference assumptions restored.");
              }}
            >
              Restore reference assumptions
            </button>
          </Panel>
          <Panel
            title="Interstate planning policy"
            note="Basin-level obligations require an authorised KRS-specific direction."
          >
            <label>
              Policy mode
              <select
                value={o.policyMode || "prototype"}
                onChange={(e) => set("policyMode", e.target.value)}
              >
                <option value="prototype">
                  Prototype percentage of new inflow
                </option>
                <option value="schedule">
                  User-supplied authorised schedule
                </option>
              </select>
            </label>
            {o.policyMode === "schedule" && (
              <>
                <label>
                  Direction or publication reference
                  <input
                    value={o.policyReference || ""}
                    onChange={(e) => set("policyReference", e.target.value)}
                  />
                </label>
                <Fields
                  options={o}
                  set={set}
                  fields={[
                    [
                      "scheduledRelease",
                      "One-period required release (TMC)",
                      0,
                    ],
                  ]}
                />
                <label>
                  Monthly schedule file (JSON)
                  <input
                    type="file"
                    accept=".json"
                    onChange={async (e) => {
                      try {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 24000)
                          throw Error("Schedule exceeds 24 KB");
                        const schedule = JSON.parse(await file.text());
                        if (
                          !schedule ||
                          Array.isArray(schedule) ||
                          typeof schedule !== "object" ||
                          !Object.keys(schedule).length ||
                          Object.entries(schedule).some(
                            ([k, v]) =>
                              !/^\d{4}-(0[1-9]|1[0-2])$/.test(k) ||
                              !Number.isFinite(v) ||
                              v < 0 ||
                              v > 100,
                          )
                        )
                          throw Error(
                            "Provide YYYY-MM keys and monthly requirements between 0 and 100 TMC",
                          );
                        set("schedule", schedule);
                        msg("Monthly schedule loaded.");
                      } catch (err) {
                        fail(err.message);
                      }
                    }}
                  />
                </label>
                <p>
                  Supply a JSON object with a TMC requirement for every forecast
                  month, including explicit zeroes. Loaded months:{" "}
                  {Object.keys(o.schedule || {}).length}. Operator-entered
                  directions require independent verification.
                </p>
              </>
            )}
          </Panel>
          <Panel title="Operator access">
            {auth}
            <p>
              Use the operator token configured on the server for protected
              actions.
            </p>
          </Panel>
          <Panel title="Device and source configuration">
            <div className="actions">
              <button onClick={() => go("monitoring")}>Tank calibration</button>
              <button onClick={() => go("data-sources")}>
                Source connections
              </button>
            </div>
          </Panel>
        </>
      )}
      {page === "monitoring" &&
        (mode === "planning" ? (
          <Panel title="Select a tank dataset">
            <p>
              Switch to Live prototype mode for physical readings or
              Demonstration mode for the simulator.
            </p>
          </Panel>
        ) : (
          <>
            <Panel
              title={
                mode === "demo"
                  ? "Simulated tank telemetry"
                  : "ESP32 tank telemetry"
              }
              note="One ultrasonic sensor · updates every five seconds"
            >
              <div className="stats">
                {[
                  ["Connection", data?.connected ? "Connected" : "Offline"],
                  ["Water depth", num(latest?.waterDepthCm) + " cm"],
                  ["Volume", num(latest?.volumeLitres) + " L"],
                  ["Fill level", num(latest?.fillPercentage) + "%"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <small>{k}</small>
                    <b>{v}</b>
                  </div>
                ))}
              </div>
              <p>
                Last reading {latest?.timestamp || "unavailable"}.{" "}
                {mode === "demo"
                  ? "Run npm run simulate:iot to stream labelled simulator measurements."
                  : "Connect the configured ESP32 to begin."}
              </p>
              {data?.readings?.length > 0 && (
                <Table
                  cols={["Timestamp", "Depth (cm)", "Volume (L)", "Fill (%)"]}
                  rows={data.readings
                    .slice(0, 8)
                    .map((r) => [
                      r.timestamp,
                      num(r.waterDepthCm),
                      num(r.volumeLitres),
                      num(r.fillPercentage),
                    ])}
                />
              )}
            </Panel>
            <Panel
              title="Controlled measurement session"
              note="Isolate the tank to a single fill or release. Stabilise the level at both endpoints."
            >
              <div className="actions">
                {["fill", "release"].map((k) => (
                  <button
                    disabled={busy || !!data?.activeSession}
                    key={k}
                    onClick={() =>
                      act(() =>
                        send("iot/session/start", {
                          sessionId: crypto.randomUUID(),
                          kind: k,
                          controlled: true,
                          rate: o.allocationRate,
                        }),
                      )
                    }
                  >
                    Start controlled {k}
                  </button>
                ))}
                <button
                  disabled={busy || !data?.activeSession}
                  onClick={() =>
                    act(() =>
                      send("iot/session/complete", {
                        sessionId: data.activeSession.sessionId,
                        controlled: true,
                      }),
                    )
                  }
                >
                  Complete session
                </button>
                <button
                  disabled={busy || !data?.activeSession}
                  onClick={() =>
                    act(() =>
                      send("iot/session/complete", {
                        sessionId: data.activeSession.sessionId,
                        cancel: true,
                      }),
                    )
                  }
                >
                  Cancel session
                </button>
              </div>
            </Panel>
            <Panel
              title="Tank calibration"
              note={
                data?.calibration
                  ? "Active geometry: " +
                    [
                      data.calibration.lengthCm,
                      data.calibration.breadthCm,
                      data.calibration.usableHeightCm,
                    ].join(" × ") +
                    " cm"
                  : "Dimensions in centimetres"
              }
            >
              <Fields
                options={cal}
                set={(k, v) => C((prev) => ({ ...prev, [k]: v }))}
                fields={[
                  ["lengthCm", "Tank length", 40, 1, 1000],
                  ["breadthCm", "Tank breadth", 25, 1, 1000],
                  ["usableHeightCm", "Usable height", 30, 1, 1000],
                  ["mountCm", "Sensor to bottom", 30, 1, 1000],
                ]}
              />
              <button
                disabled={busy}
                onClick={() => act(() => send("iot/calibrate", cal))}
              >
                Apply calibration
              </button>
              <label>
                Known displaced volume (L)
                <input
                  type="number"
                  min="0"
                  max={
                    (cal.lengthCm * cal.breadthCm * cal.usableHeightCm) / 1000
                  }
                  value={displaced}
                  onChange={(e) => D(Math.max(0, +e.target.value))}
                />
              </label>
              <p>
                Estimated available tank capacity{" "}
                {num(
                  Math.max(
                    0,
                    (cal.lengthCm * cal.breadthCm * cal.usableHeightCm) / 1000 -
                      displaced,
                  ),
                )}{" "}
                L.
              </p>
            </Panel>
          </>
        ))}
      {page === "allocation" && (
        <>
          <Panel
            title="Allocation ledger"
            note={
              (mode === "demo" ? "Simulated tank" : source) +
              " · " +
              (mode === "planning" ? "TMC" : "litres")
            }
          >
            <h2>
              {num(data?.outstanding)} {data?.unit} outstanding
            </h2>
            <p>
              Obligations accrue on controlled collections. Forecasts leave this
              ledger unchanged.
            </p>
            <Table
              cols={[
                "Event",
                "Collected",
                "Accrued",
                "Released",
                "Excess",
                "Closing",
              ]}
              rows={(data?.events || []).map((r) => [
                r.kind,
                num(r.collected),
                num(r.accrued),
                num(r.actualRelease),
                num(r.excess),
                num(r.closing),
              ])}
            />
          </Panel>
          {mode !== "prototype" && (
            <Panel title="Record an allocation event">
              <div className="fields">
                <label>
                  Event type
                  <select value={kind} onChange={(e) => K(e.target.value)}>
                    {["fill", "release", "adjustment"].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Amount ({mode === "demo" ? "L" : "TMC"})
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => A(+e.target.value)}
                  />
                </label>
                <label>
                  Evidence / authorisation reference
                  <input
                    value={reference}
                    onChange={(e) => R(e.target.value)}
                  />
                </label>
              </div>
              <div className="actions">
                <button
                  disabled={busy || !reference.trim()}
                  onClick={() =>
                    act(async () => {
                      await send("allocation/events", {
                        eventId: encodeURIComponent(reference.trim())
                          .replace(/[^A-Za-z0-9_.:-]/g, "_")
                          .slice(0, 100),
                        kind,
                        amount,
                        rate: o.allocationRate,
                        reference,
                      });
                      R("");
                    })
                  }
                >
                  Save event
                </button>
                {mode === "demo" && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      act(() =>
                        send("allocation/events", {
                          eventId: "guided-ten-litres",
                          kind: "fill",
                          amount: 10,
                          rate: 0.27,
                          reference: "Guided synthetic 10 L fill",
                        }),
                      )
                    }
                  >
                    Demonstrate 10 L collection
                  </button>
                )}
              </div>
            </Panel>
          )}
        </>
      )}
      {page === "data-sources" && (
        <>
          <Panel
            title="Monthly reservoir import"
            note="Validated CSV or XLSX · saved to KRS planning mode"
          >
            <p>
              Use monthly inflow and rainfall totals with month-end storage.
              Dates identify the first day of each month.
            </p>
            <code>date,storageTmc,inflowTmc,rainfallMm</code>
            <div className="fields">
              <label>
                File
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={(e) => F(e.target.files?.[0])}
                />
              </label>
              <label>
                Source / citation
                <input
                  value={label}
                  onChange={(e) => L(e.target.value)}
                  placeholder="Publisher and dataset"
                />
              </label>
            </div>
            <button
              disabled={!file || !label || busy}
              onClick={() =>
                act(async () => {
                  const f = new FormData();
                  f.append("file", file);
                  f.append("source", label);
                  const v = await request("data/import", token, f);
                  msg(v.count + " monthly records imported into KRS planning.");
                })
              }
            >
              <FileUp size={15} /> Import dataset
            </button>
          </Panel>
          <Panel
            title="Source registry"
            note="Connectivity and cached observations"
            action={
              <button
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await send("data/sync", {});
                    msg(
                      "Synchronisation completed. Check each adapter status.",
                    );
                  })
                }
              >
                Synchronise
              </button>
            }
          >
            <Table
              cols={["Source", "Dataset", "Status", "Last success", "Details"]}
              rows={(Array.isArray(data) ? data : []).map((s) => [
                <details key={s.id}>
                  <summary>{s.name}</summary>
                  <dl>
                    {Object.entries({
                      Provenance: s.provenance,
                      Authentication: s.auth,
                      Freshness: s.freshness,
                      "Last attempt": s.lastAttempt,
                      Coverage: s.dateRange,
                    }).map(([key, value]) => (
                      <div key={key}>
                        <dt>{key}</dt>
                        <dd>
                          {typeof value === "object"
                            ? JSON.stringify(value)
                            : String(value || "Unavailable")}
                        </dd>
                      </div>
                    ))}
                    <dt>Publisher</dt>
                    <dd>
                      <a href={s.url}>Source documentation</a>
                    </dd>
                  </dl>
                </details>,
                s.dataset,
                s.status,
                s.lastSuccess || "—",
                s.error || s.resolution,
              ])}
            />
          </Panel>
          {weather?.records?.length > 0 && (
            <Panel
              title="KRS point weather outlook"
              note={
                "Open-Meteo · " +
                weather.status +
                " · retrieved " +
                weather.retrievedAt
              }
            >
              <Table
                cols={[
                  "Date",
                  "Precipitation (mm)",
                  "Mean temperature (°C)",
                  "Reference ET (mm)",
                ]}
                rows={weather.records.map((r) => [
                  r.date,
                  num(r.precipitationMm),
                  num(r.temperatureC, 1),
                  num(r.referenceETmm),
                ])}
              />
              <p>
                Reference evapotranspiration describes atmospheric demand.
                Reservoir evaporation and river inflow require separate
                calibration.
              </p>
            </Panel>
          )}
        </>
      )}
      {page === "reports" && (
        <Panel title="Reservoir advisory report" note={source}>
          <p>
            Export the current assumptions, forecast water balance, reserve
            shortfalls, recommended release and intervention comparisons.
          </p>
          {ref && (
            <div className="stats">
              <div>
                <small>Forecast horizon</small>
                <b>{o.months} months</b>
              </div>
              <div>
                <small>Scenario</small>
                <b>{o.scenario}</b>
              </div>
              <div>
                <small>Reserve</small>
                <b>{num(o.reserve)} TMC</b>
              </div>
            </div>
          )}
          <div className="actions">
            {["pdf", "csv"].map((f) => (
              <button
                disabled={!proj || busy}
                key={f}
                onClick={() => act(() => report(f))}
              >
                <Download size={15} /> Download {f.toUpperCase()}
              </button>
            ))}
          </div>
        </Panel>
      )}
      {["reservoir", "data-sources", "allocation", "monitoring"].includes(
        page,
      ) &&
        !data &&
        !error &&
        mode !== "planning" && <p className="empty">Loading records…</p>}
    </>
  );
}
