export function Panel({ title, note, action, children }) {
  return (
    <section className="panel">
      <header>
        <div>
          <h2>{title}</h2>
          {note && <p>{note}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
export function Fields({ options, set, fields }) {
  return (
    <div className="fields">
      {fields.map(([k, label, def, min = 0, max = 100, step = 0.1]) => (
        <label key={k}>
          {label}
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={options[k] ?? def}
            onChange={(e) => {
              const v = e.target.valueAsNumber;
              if (Number.isFinite(v) && v >= min && v <= max) set(k, v);
            }}
          />
        </label>
      ))}
    </div>
  );
}
export function Table({ cols, rows }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {cols.map((v) => (
              <th key={v}>{v}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="empty">No records available.</p>}
    </div>
  );
}
