"use client";
import { useState } from "react";
import { Panel, Table } from "./Controls";
import { num } from "./config";
export default function InterventionPanel({ results, scenario, months }) {
  const [selected, select] = useState(results[0].name),
    [costs, estimate] = useState({}),
    [durations, duration] = useState({});
  const action = results.find((row) => row.name === selected),
    cost = costs[selected],
    durationMonths = durations[selected];
  return (
    <Panel
      title="Intervention comparison"
      note={"Same " + scenario + " scenario · " + months + " months"}
    >
      <div className="fields">
        <label>
          Intervention
          <select value={selected} onChange={(e) => select(e.target.value)}>
            {results.map((row) => (
              <option key={row.name}>{row.name}</option>
            ))}
          </select>
        </label>
        <label>
          Estimated cost (INR)
          <input
            type="number"
            min="0"
            value={cost ?? ""}
            onChange={(e) => estimate({ ...costs, [selected]: e.target.value })}
          />
        </label>
        <label>
          Implementation duration (months)
          <input
            type="number"
            min="0"
            value={durationMonths ?? ""}
            onChange={(e) =>
              duration({ ...durations, [selected]: e.target.value })
            }
          />
        </label>
      </div>
      <div className="stats">
        <div>
          <small>Baseline unmet demand</small>
          <b>{num(action.before.totalUnmet)} TMC</b>
        </div>
        <div>
          <small>With intervention</small>
          <b>{num(action.after.totalUnmet)} TMC</b>
        </div>
        <div>
          <small>Cost per TMC of unmet demand avoided</small>
          <b>
            {cost > 0 && action.unmetReduction > 0
              ? "₹" + num(cost / action.unmetReduction, 0)
              : "Unavailable"}
          </b>
        </div>
      </div>
      <p>
        {action.reducedShortageMonths > 0
          ? selected +
            " prevents " +
            action.reducedShortageMonths +
            " shortage months in this scenario."
          : selected +
            " does not reduce the count of shortage months in this scenario."}{" "}
        Results assume benefits begin in the first simulated month. Entered
        costs and lead times are planning estimates.
      </p>
      <Table
        cols={[
          "Intervention",
          "Demand saved (TMC)",
          "Capacity gained (TMC)",
          "Shortage months avoided",
          "Unmet reduction (TMC)",
        ]}
        rows={results.map((i) => [
          i.name,
          num(i.waterSaved),
          num(i.capacityGain),
          i.reducedShortageMonths,
          num(i.unmetReduction),
        ])}
      />
    </Panel>
  );
}
