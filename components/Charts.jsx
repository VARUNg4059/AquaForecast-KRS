"use client";
import { useState } from "react";
export function Hydrograph({
  rows,
  daily = false,
  reserve = 15,
  kind = "storage",
  label = "Storage",
  unit = "TMC",
  second,
  secondLabel,
  range = true,
}) {
  const [hover, setHover] = useState(null);
  const data = rows.filter((x) => Number.isFinite(x[kind]));
  if (!data.length)
    return <p className="empty">No observations in this period.</p>;
  const w = 800,
    h = 210,
    l = 43,
    r = 16,
    t = 14,
    b = 32,
    pw = w - l - r,
    ph = h - t - b;
  const max = Math.max(
    5,
    Math.ceil(
      Math.max(
        ...data.map((v) => Math.max(v[kind], second ? v[second] || 0 : 0)),
        range ? reserve : 0,
      ) / 5,
    ) * 5,
  );
  const x = (i) => l + (pw * i) / Math.max(1, data.length - 1),
    y = (v) => t + ph * (1 - v / max);
  const path = (key) =>
    data
      .map(
        (d, i) =>
          (i ? "L" : "M") + x(i).toFixed(1) + " " + y(d[key] || 0).toFixed(1),
      )
      .join(" ");
  const active = hover === null ? null : data[Math.min(hover, data.length - 1)];
  return (
    <div>
      <div className="legend">
        <span>
          <i />
          {label}
        </span>
        {second && (
          <span>
            <i className="green" />
            {secondLabel}
          </span>
        )}
        {range && (
          <span>
            <i className="dash" />
            Minimum reserve
          </span>
        )}
        <small>
          {active
            ? active.date + " · " + active[kind].toFixed(2) + " " + unit
            : unit}
        </small>
      </div>
      <svg
        viewBox={"0 0 " + w + " " + h}
        className="plot"
        role="img"
        aria-label={label + " over time in " + unit}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const pos = (((e.clientX - box.left) / box.width) * w - l) / pw;
          setHover(
            Math.max(
              0,
              Math.min(data.length - 1, Math.round(pos * (data.length - 1))),
            ),
          );
        }}
      >
        <defs>
          <linearGradient id="waterfill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#07a59d" stopOpacity=".27" />
            <stop offset="1" stopColor="#07a59d" stopOpacity=".025" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line
              x1={l}
              x2={w - r}
              y1={y((max * i) / 4)}
              y2={y((max * i) / 4)}
              stroke="#dce5e8"
              strokeDasharray="3 4"
            />
            <text x={l - 9} y={y((max * i) / 4) + 4} textAnchor="end">
              {+((max * i) / 4).toFixed(1)}
            </text>
          </g>
        ))}
        <path
          d={
            path(kind) +
            " L" +
            x(data.length - 1) +
            " " +
            y(0) +
            " L" +
            l +
            " " +
            y(0) +
            "Z"
          }
          fill="url(#waterfill)"
        />
        <path
          d={path(kind)}
          fill="none"
          stroke="#008a83"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {second && (
          <path d={path(second)} fill="none" stroke="#5185bf" strokeWidth="2" />
        )}
        {range && (
          <line
            x1={l}
            x2={w - r}
            y1={y(reserve)}
            y2={y(reserve)}
            stroke="#b88341"
            strokeDasharray="7 5"
          />
        )}
        {data.map(
          (d, i) =>
            i % Math.max(1, Math.ceil(data.length / 7)) === 0 && (
              <text key={i} textAnchor="middle" x={x(i)} y={h - 7}>
                {daily ? d.date.slice(5, 10) : d.date.slice(0, 7)}
              </text>
            ),
        )}
        {active && (
          <circle
            cx={x(Math.min(hover, data.length - 1))}
            cy={y(active[kind])}
            r="5"
            fill="#083a48"
            stroke="white"
            strokeWidth="2"
          />
        )}
        {data.length === 1 && !active && (
          <circle cx={x(0)} cy={y(data[0][kind])} r="4" fill="#008a83" />
        )}
      </svg>
    </div>
  );
}
