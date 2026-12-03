const sites = [
  ["Harangi", 12 + 29 / 60 + 38 / 3600, 75 + 54 / 60 + 18 / 3600],
  ["Hemavathy", 12.75, 76.05],
  ["KRS", 12 + 25 / 60 + 28 / 3600, 76 + 34 / 60 + 19 / 3600],
  ["Kabini", 11 + 58 / 60 + 26 / 3600, 76 + 21 / 60 + 6 / 3600],
];
export default function BasinMap() {
  const x = (lon) => 72 + (lon - 75.8) * 520,
    y = (lat) => 24 + (12.85 - lat) * 245;
  return (
    <figure style={{ margin: 0 }}>
      <svg
        viewBox="0 0 555 280"
        style={{
          display: "block",
          width: "100%",
          maxHeight: 340,
          background: "#f0f7f6",
          borderRadius: 8,
        }}
        aria-label="Coordinate map of KRS, Harangi, Hemavathy and Kabini reservoirs"
        role="img"
      >
        {[75.8, 76, 76.2, 76.4, 76.6].map((v) => (
          <g key={v}>
            <line x1={x(v)} x2={x(v)} y1={24} y2={253} stroke="#c6dddc" />
            <text
              x={x(v)}
              y={271}
              textAnchor="middle"
              fontSize={12}
              fill="#577577"
            >
              {v}° E
            </text>
          </g>
        ))}
        {[12, 12.2, 12.4, 12.6, 12.8].map((v) => (
          <g key={v}>
            <line x1={55} x2={530} y1={y(v)} y2={y(v)} stroke="#c6dddc" />
            <text
              x={49}
              y={y(v) + 4}
              textAnchor="end"
              fontSize={12}
              fill="#577577"
            >
              {v}° N
            </text>
          </g>
        ))}
        {sites.map(([name, lat, lon]) => (
          <g key={name}>
            <circle
              cx={x(lon)}
              cy={y(lat)}
              r={name === "KRS" ? 9 : 6}
              fill={name === "KRS" ? "#067c75" : "#46677b"}
              stroke="white"
              strokeWidth={2}
            />
            <text x={x(lon) + 12} y={y(lat) + 4} fontSize={15} fill="#163e4e">
              {name}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        Reservoir locations in the Cauvery basin · CWC National Register of
        Specified Dams, 2025
      </figcaption>
    </figure>
  );
}
