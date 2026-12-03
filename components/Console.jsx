"use client";
import { useEffect, useState } from "react";
import {
  Waves,
  Menu,
  MapPin,
  Play,
  PanelLeftClose,
  Layers,
  CloudRain,
  Droplets,
  ShieldCheck,
  Activity,
  ChevronRight,
  FlaskConical,
} from "lucide-react";
import { groups, pages, base, num, guide } from "./config";
import {
  reference,
  history,
  project,
  projectDaily,
  comparePlans,
  interventions,
  demandAt,
} from "../lib/model.mjs";
import { Panel, Fields, Table } from "./Controls";
import { Hydrograph } from "./Charts";
import InterventionPanel from "./InterventionPanel";
import Operations from "./Operations";
const demoHistory = history();
export default function Console({ page: initial }) {
  const [page, nav] = useState(initial),
    [mode, modeSet] = useState("demo"),
    [opts, optsSet] = useState(base),
    [collapsed, collapse] = useState(false),
    [stage, stageSet] = useState(-1),
    [range, rangeSet] = useState(12),
    [imported, setImported] = useState([]),
    [refresh, reload] = useState(0),
    [status, msg] = useState(""),
    [day, setDay] = useState(0),
    [token, setToken] = useState(""),
    [hydrated, ready] = useState(false);
  useEffect(() => {
    try {
      const pref = JSON.parse(localStorage.getItem("aqua-options") || "null");
      if (pref) optsSet({ ...base, ...pref });
    } catch {}
    ready(true);
    const pop = () => nav(location.pathname.slice(1) || "dashboard");
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (hydrated) localStorage.setItem("aqua-options", JSON.stringify(opts));
  }, [opts, hydrated]);
  useEffect(() => {
    let alive = true;
    if (mode === "planning")
      fetch("/api/historical?mode=planning")
        .then((r) => r.json())
        .then((v) => {
          if (alive && Array.isArray(v)) setImported(v);
        })
        .catch(() => msg("Import history unavailable"));
    return () => {
      alive = false;
    };
  }, [mode, refresh]);
  const go = (id) => {
      nav(id);
      window.history.pushState(null, "", "/" + id);
      msg("");
      if (window.innerWidth <= 790) collapse(false);
      window.scrollTo(0, 0);
    },
    choose = (m) => {
      modeSet(m);
      setDay(0);
      stageSet(-1);
      msg("");
      if (m === "prototype") go("monitoring");
    },
    step = (i) => {
      stageSet(i);
      if (i >= 0) {
        modeSet("demo");
        if (i === 0 || i === 3 || i === 4)
          optsSet({ ...base, scenario: i === 4 ? "drought" : "normal" });
        go(guide[i][0]);
      }
    };
  const set = (k, v) => optsSet((o) => ({ ...o, [k]: v })),
    hist = mode === "demo" ? demoHistory : mode === "planning" ? imported : [],
    o = {
      ...opts,
      ...(mode === "planning" && hist.length
        ? { storage: hist.at(-1).storage }
        : {}),
    };
  let proj, ref, err;
  try {
    if (hist.length) {
      proj = project(o, hist);
      ref = reference(o.scenario, {
        ...o,
        ...(mode === "planning" && o.inflow === undefined
          ? { inflow: proj.periods[0].inflow }
          : {}),
      });
    }
  } catch (e) {
    err = e.message;
  }
  const source =
    mode === "demo"
      ? "Synthetic demo"
      : mode === "planning"
        ? "Imported records"
        : "Prototype sensor";
  const scenario = (
    <div className="segments" aria-label="Rainfall scenario">
      {["wet", "normal", "drought", "severe"].map((v) => (
        <button
          key={v}
          aria-pressed={o.scenario === v}
          className={o.scenario === v ? "selected" : ""}
          onClick={() =>
            optsSet(({ inflow, ...prev }) => ({ ...prev, scenario: v }))
          }
        >
          {v === "severe" ? "Severe drought" : v}
        </button>
      ))}
    </div>
  );
  const ops = [
    "monitoring",
    "allocation",
    "data-sources",
    "reports",
    "settings",
    "reservoir",
  ];
  function dashboard() {
    const cards = [
      [
        "Current storage",
        o.storage,
        "TMC",
        Droplets,
        "Opening scenario storage",
      ],
      ["Predicted inflow", ref.inflow, "TMC", CloudRain, "One-period outlook"],
      [
        "Interstate allocation",
        ref.allocation,
        "TMC",
        Layers,
        o.policyMode === "schedule"
          ? "Referenced schedule"
          : num(o.allocationRate * 100, 0) + "% of new inflow",
      ],
      [
        "Reserve surplus",
        ref.surplus - ref.shortfall,
        "TMC",
        ShieldCheck,
        "After requested release",
      ],
    ];
    return (
      <>
        <div className="metrics">
          {cards.map(([name, val, u, Icon, sub]) => (
            <article key={name}>
              <div className="metric-label">
                <span>{name}</span>
                <Icon size={18} />
              </div>
              <strong>
                {num(val)} <small>{u}</small>
              </strong>
              <p>{sub}</p>
              <span className="data-tag">{source}</span>
            </article>
          ))}
        </div>
        <div className="primary-grid">
          <Panel
            title="Storage outlook"
            note="Projected monthly closing storage"
            action={
              <select
                aria-label="Chart horizon"
                value={range}
                onChange={(e) => rangeSet(+e.target.value)}
              >
                <option value={12}>12 months</option>
                <option value={24}>24 months</option>
                <option value={60}>5 years</option>
                <option value={120}>10 years</option>
              </select>
            }
          >
            <Hydrograph
              rows={proj.periods.slice(0, range)}
              reserve={o.reserve}
            />
            <div className="foot">{source} · Seasonal inflow model</div>
          </Panel>
          <section className="decision">
            <div className="dec-head">
              <Activity size={18} /> Release advisory
            </div>
            <span className="risk" data-risk={ref.risk}>
              {ref.risk}
            </span>
            <h2>
              {num(ref.recommended)} <small>TMC</small>
            </h2>
            <p>Recommended local withdrawal</p>
            <hr />
            <div className="pair">
              <span>Requested</span>
              <b>{num(ref.demand)} TMC</b>
            </div>
            <div className="pair">
              <span>Minimum reserve</span>
              <b>{num(o.reserve)} TMC</b>
            </div>
            <button onClick={() => go("optimiser")}>
              Review release plan <ChevronRight size={15} />
            </button>
          </section>
        </div>
        <Panel
          title="Scenario comparison"
          note="Same opening storage. Different inflow assumptions."
          action={
            <button onClick={() => go("simulator")}>Open simulator</button>
          }
        >
          <Table
            cols={[
              "Rainfall scenario",
              "Opening storage",
              "Predicted inflow",
              "Closing storage",
              "Reserve-safe release",
            ]}
            rows={["normal", "drought"].map((s) => {
              const { inflow: ignored, ...shared } = o;
              let rr = reference(s, {
                ...shared,
                ...(mode === "planning"
                  ? {
                      inflow: project({ ...o, scenario: s }, hist).periods[0]
                        .inflow,
                    }
                  : {}),
              });
              return [
                s,
                num(rr.storage) + " TMC",
                num(rr.inflow) + " TMC",
                num(rr.remaining) + " TMC",
                num(rr.recommended) + " TMC",
              ];
            })}
          />
        </Panel>
        <Panel
          title="Reservoir conditions"
          note={source + " · latest input period " + hist.at(-1).date}
        >
          <div className="stats">
            {[
              ["Gross capacity (design)", "49.45 TMC"],
              ["Scenario usable capacity", num(o.capacity) + " TMC"],
              ["Reported gauge", "Unavailable"],
              [
                "Opening allocation commitment",
                num(o.outstanding || 0) + " TMC",
              ],
              ["Local demand", num(ref.demand) + " TMC"],
              ["Minimum reserve", num(o.reserve) + " TMC"],
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <b>{v}</b>
              </div>
            ))}
          </div>
        </Panel>
      </>
    );
  }
  function analysis() {
    if ((!proj || !ref) && !(page === "historical" && hist.length))
      return (
        <Panel title="Reservoir observations required">
          <p>
            {err ||
              "Choose Demonstration mode or import reservoir-scale monthly records for KRS planning."}
          </p>
          <button onClick={() => go("data-sources")}>
            Open data source centre
          </button>
        </Panel>
      );
    if (page === "dashboard") return dashboard();
    if (page === "historical") {
      const rows = hist.slice(-range);
      return (
        <Panel
          title="Historical storage and inflow"
          note={source}
          action={
            <select
              aria-label="History window"
              value={range}
              onChange={(e) => rangeSet(+e.target.value)}
            >
              {[12, 24, 60, 120, 180].map((n) => (
                <option key={n} value={n}>
                  {n} months
                </option>
              ))}
            </select>
          }
        >
          <Hydrograph
            rows={rows}
            second="inflow"
            secondLabel="Inflow"
            range={false}
          />
          <Table
            cols={["Month", "Storage (TMC)", "Inflow (TMC)", "Rain (mm)"]}
            rows={rows
              .toReversed()
              .map((r) => [
                r.date,
                num(r.storage),
                num(r.inflow),
                num(r.rainfall),
              ])}
          />
          <button onClick={() => go("data-sources")}>
            Import observations
          </button>
        </Panel>
      );
    }
    if (page === "forecast") {
      let daily =
        day && mode === "demo"
          ? projectDaily({ ...o, days: day }, undefined, proj.periods)
          : null;
      return (
        <>
          <Panel title="Forecast horizon" action={scenario}>
            <div className="actions">
              <select
                aria-label="Forecast horizon"
                value={day ? "d" + day : o.months}
                onChange={(e) => {
                  if (e.target.value.startsWith("d"))
                    setDay(+e.target.value.slice(1));
                  else {
                    setDay(0);
                    set("months", +e.target.value);
                  }
                }}
              >
                {mode === "demo" &&
                  [1, 7, 30].map((n) => (
                    <option value={"d" + n} key={n}>
                      {n} days
                    </option>
                  ))}
                {[3, 6, 12, 60, 120].map((n) => (
                  <option key={n} value={n}>
                    {n} months
                  </option>
                ))}
              </select>
              <button
                onClick={async () => {
                  try {
                    const r = await fetch("/api/forecast/run", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        Authorization: "Bearer " + token,
                      },
                      body: JSON.stringify({
                        mode,
                        options: o,
                        ...(daily && { days: day }),
                      }),
                    });
                    msg(
                      r.ok
                        ? daily
                          ? day + "-day forecast saved."
                          : "Monthly forecast saved."
                        : (await r.json()).error,
                    );
                  } catch {
                    msg("Could not save forecast");
                  }
                }}
              >
                {daily ? "Save daily forecast" : "Save monthly forecast"}
              </button>
            </div>
            <Hydrograph
              rows={daily ? daily.periods : proj.periods}
              daily={!!daily}
              reserve={o.reserve}
            />
            <p>
              {daily
                ? daily.method
                : "Calendar-month seasonal quantiles. Earliest shortage: " +
                  (proj.summary.earliestShortage || "None in horizon")}
              . {source}.
            </p>
          </Panel>
          {daily ? (
            <Panel
              title="Daily water balance"
              note="Daily inflow comes from the seven-day observation series. Monthly demand, losses and scheduled volumes are spread evenly across calendar days."
            >
              <Table
                cols={[
                  "Date",
                  "Opening (TMC)",
                  "Inflow (TMC)",
                  "Demand (TMC)",
                  "Closing (TMC)",
                  "Reserve shortfall (TMC)",
                ]}
                rows={daily.periods.map((r) => [
                  r.date,
                  num(r.openingStorage),
                  num(r.inflow, 3),
                  num(r.demand, 3),
                  num(r.storage),
                  num(r.shortfall),
                ])}
              />
            </Panel>
          ) : (
            <Panel title="Annual water balance">
              <Table
                cols={[
                  "Year",
                  "Inflow (TMC)",
                  "Demand (TMC)",
                  "Closing (TMC)",
                  "Shortage months",
                ]}
                rows={proj.annual.map((r) => [
                  r.year,
                  num(r.inflow),
                  num(r.demand),
                  num(r.storage),
                  r.shortageMonths,
                ])}
              />
            </Panel>
          )}
        </>
      );
    }
    if (page === "simulator" || page === "optimiser")
      return (
        <>
          <Panel title="Rainfall and withdrawal assumptions" action={scenario}>
            <Fields
              options={{ ...o, inflow: ref.inflow }}
              set={set}
              fields={[
                ["storage", "Opening storage (TMC)", 20],
                ["inflow", "Predicted inflow (TMC)", 10],
                ["domestic", "Domestic request (TMC)", 3],
                ["agricultural", "Agricultural request (TMC)", 5],
                ["industrial", "Industrial request (TMC)", 1],
                ["losses", "Losses (TMC)", 1],
                ["reserve", "Minimum reserve (TMC)", 15],
                ["allocationRate", "Allocation fraction", 0.27, 0, 1, 0.01],
                [
                  "sedimentation",
                  "Annual capacity loss (TMC)",
                  0.05,
                  0,
                  10,
                  0.01,
                ],
              ]}
            />
          </Panel>
          <Panel title="One-period release assessment" note={source}>
            <div className="stats">
              {[
                ["Closing storage", ref.remaining],
                ["Reserve shortfall", ref.shortfall],
                ["Maximum withdrawal", ref.maximumWithdrawal],
                ["Recommended", ref.recommended],
              ].map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <b>{num(v)} TMC</b>
                </div>
              ))}
            </div>
            <p>{ref.explanation}</p>
          </Panel>
          {page === "optimiser" && (
            <Panel
              title="Multi-period release plans"
              note="Reserve and demand outcomes across rainfall scenarios"
            >
              <Table
                cols={[
                  "Plan",
                  "Scenario",
                  "First withdrawal (TMC)",
                  "Reserve violations",
                  "Unmet essential (TMC)",
                ]}
                rows={comparePlans(o, hist).flatMap((p) =>
                  p.outcomes.map((r) => [
                    p.name,
                    r.scenario,
                    num(r.firstWithdrawal),
                    r.reserveViolations,
                    num(r.essentialShortfall),
                  ]),
                )}
              />
            </Panel>
          )}
        </>
      );
    if (page === "demand")
      return (
        <Panel
          title="Population and sector demand"
          note="Editable case assumptions"
        >
          <Fields
            set={set}
            options={o}
            fields={[
              ["population", "Starting population", 2000000, 1, 1e8, 1000],
              ["growth", "Annual population growth", 0.03, 0, 0.3, 0.01],
              ["lpcd", "Litres per person per day", 135, 1, 1000, 1],
              ["conservation", "Domestic conservation fraction", 0, 0, 1, 0.01],
              ["agricultural", "Agricultural TMC/month", 5],
              ["industrial", "Industrial TMC/month", 1],
              [
                "industrialGrowth",
                "Annual industrial growth",
                0.02,
                0,
                1,
                0.01,
              ],
              ["efficiency", "Irrigation efficiency", 1, 0.01, 1, 0.01],
              ["leakage", "Distribution loss fraction", 0, 0, 0.99, 0.01],
              ["recycling", "Industrial recycling fraction", 0, 0, 1, 0.01],
              ["cropFactor", "Crop demand multiplier", 1, 0, 5, 0.05],
            ]}
          />
          <Table
            cols={["Projection year", "Population", "Domestic demand (MLD)"]}
            rows={Array.from({ length: 11 }, (_, i) => {
              let d = demandAt(i, o);
              return [i, num(d.population, 0), num(d.domesticMLD)];
            })}
          />
        </Panel>
      );
    if (page === "sedimentation")
      return (
        <Panel
          title="Usable capacity over time"
          note="Scenario estimate · assumed survey age 12 years"
        >
          <Fields
            options={o}
            set={set}
            fields={[
              ["capacity", "Baseline usable capacity (TMC)", 45, 1, 100],
              [
                "sedimentation",
                "Annual capacity loss (TMC)",
                0.05,
                0,
                10,
                0.01,
              ],
              ["capacityGain", "Desilting recovery (TMC)", 0, 0, 20],
            ]}
          />
          <Hydrograph
            kind="capacity"
            label="Usable capacity"
            rows={proj.periods}
            range={false}
          />
          <p>
            Estimated capacity at the end of this horizon is{" "}
            {num(proj.periods.at(-1).capacity)} TMC. Survey age is an original
            case assumption. Tank telemetry measures surface level.
          </p>
        </Panel>
      );
    if (page === "interventions")
      return (
        <InterventionPanel
          results={interventions(o, hist)}
          scenario={o.scenario}
          months={o.months}
        />
      );
    return (
      <Panel title="Page unavailable">
        <button onClick={() => go("dashboard")}>Executive dashboard</button>
      </Panel>
    );
  }
  return (
    <div className={"shell " + (collapsed ? "collapsed" : "")}>
      <aside>
        <div className="brand">
          <span className="brandmark">
            <Waves size={24} />
          </span>
          <div>
            AquaForecast<small>Reservoir intelligence</small>
          </div>
        </div>
        <nav>
          {groups.map(([name, links]) => (
            <div key={name}>
              <h3>{name}</h3>
              {links.map(([id, title, Icon]) => (
                <a
                  href={"/" + id}
                  key={id}
                  title={title}
                  aria-current={page === id ? "page" : undefined}
                  className={page === id ? "active" : ""}
                  onClick={(e) => {
                    e.preventDefault();
                    go(id);
                  }}
                >
                  <Icon size={17} />
                  <span>{title}</span>
                </a>
              ))}
            </div>
          ))}
        </nav>
        <button className="collapse" onClick={() => collapse(!collapsed)}>
          <PanelLeftClose size={16} /> <span>Collapse sidebar</span>
        </button>
      </aside>
      <main>
        <div className="topbar">
          <button
            className="menu"
            aria-label="Toggle navigation"
            onClick={() => collapse(!collapsed)}
          >
            <Menu size={18} />
          </button>
          <span>Workspace</span>
          <ChevronRight size={14} />
          <b>{pages[page] || page}</b>
          <div className="mode">
            <FlaskConical size={15} />
            <select
              aria-label="Application mode"
              value={mode}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="demo">Demonstration mode</option>
              <option value="planning">KRS planning mode</option>
              <option value="prototype">Live prototype mode</option>
            </select>
          </div>
        </div>
        <div className="workspace">
          <div className="context">
            <MapPin size={14} /> KRS RESERVOIR <i /> CAUVERY BASIN
          </div>
          <div className="title">
            <div>
              <h1>{pages[page] || "Page unavailable"}</h1>
              <p>
                {page === "dashboard"
                  ? "Water availability, forecast conditions and release guidance."
                  : source + " · Krishna Raja Sagara, Karnataka"}
              </p>
            </div>
            <button className="guided" onClick={() => step(0)}>
              <Play size={14} /> Guided demo
            </button>
          </div>
          {stage >= 0 && (
            <div className="guide">
              <b>Demo {stage + 1}/8</b>
              <span>{guide[stage][1]}</span>
              <button onClick={() => step(stage === 7 ? -1 : stage + 1)}>
                {stage === 7 ? "Finish" : "Next"}
              </button>
              <button aria-label="Close guide" onClick={() => stageSet(-1)}>
                ×
              </button>
            </div>
          )}
          {status && (
            <div role="status" className="notice">
              {status}
            </div>
          )}
          {ops.includes(page) ? (
            <Operations
              key={mode + "/" + page}
              {...{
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
              }}
              reset={() => optsSet({ ...base })}
            />
          ) : (
            analysis()
          )}
          <footer>
            <Waves size={15} /> AquaForecast{" "}
            <span>Decision support prototype</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
