import { useState } from 'react'
import { useLoad, Table, PageHead, money } from '../ui'

export const CAT_COLORS = { Camera: 'var(--cat-camera)', Lock: 'var(--cat-lock)', Thermostat: 'var(--cat-thermostat)', Sensor: 'var(--cat-sensor)', Light: 'var(--cat-light)', Plug: 'var(--cat-plug)' }
function SqlBox({ sql }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="sqlbox">
      <button className="sm ghost" onClick={() => setOpen(!open)}>{open ? 'Hide SQL' : 'Show SQL'}</button>
      {open && <pre>{sql}</pre>}
    </div>
  )
}

// horizontal bars used by several reports
function Bars({ rows, label, value, fmt = v => v, color }) {
  const max = Math.max(...rows.map(r => +r[value]), 1)
  return (
    <div className="bars">
      {rows.map((r, i) => (
        <div key={i} className="bar-row">
          <span className="bar-label">{label(r)}</span>
          <span className="bar-track"><span className="bar" style={{ width: (100 * r[value] / max) + '%', background: color ? color(r) : undefined }} /></span>
          <span className="bar-val">{fmt(r[value])}</span>
        </div>
      ))}
    </div>
  )
}

// 4a. Total events per device category per month (pivot table + stacked bars)
export function EventsByCategory() {
  const [d] = useLoad('/reports/events-per-category-month')
  if (!d) return null
  const months = [...new Set(d.rows.map(r => r.month))]
  const cats = [...new Set(d.rows.map(r => r.category))]
  const get = (c, m) => d.rows.find(r => r.category === c && r.month === m)?.total_events || 0
  const monthTotal = m => cats.reduce((s, c) => s + get(c, m), 0)
  const max = Math.max(...months.map(monthTotal))
  return (
    <>
      <PageHead title="Events per category per month" sub="COUNT of EVENT rows grouped by DEVICE.Category and month"><SqlBox sql={d.sql} /></PageHead>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Category</th>{months.map(m => <th key={m} className="num">{m}</th>)}<th className="num">Total</th></tr></thead>
          <tbody>
            {cats.map(c => <tr key={c}><td><span className="swatch" style={{ background: CAT_COLORS[c] }} />{c}</td>
              {months.map(m => <td key={m} className="num">{get(c, m)}</td>)}
              <td className="num"><b>{months.reduce((s, m) => s + get(c, m), 0)}</b></td></tr>)}
            <tr className="total"><td>All</td>{months.map(m => <td key={m} className="num">{monthTotal(m)}</td>)}
              <td className="num">{months.reduce((s, m) => s + monthTotal(m), 0)}</td></tr>
          </tbody>
        </table>
      </div>
      <div className="stack-chart">
        {months.map(m => (
          <div key={m} className="stack-col">
            <div className="stack" style={{ height: (100 * monthTotal(m) / max) + '%' }}>
              {cats.map(c => <span key={c} title={`${c}: ${get(c, m)}`} style={{ flex: get(c, m), background: CAT_COLORS[c] }} />)}
            </div>
            <small>{m}</small>
          </div>
        ))}
      </div>
    </>
  )
}

// 4b. Average number of readings per device (plus average reading values)
export function AvgReadings() {
  const [c] = useLoad('/reports/readings-per-device')
  const [d] = useLoad('/reports/avg-readings')
  if (!c || !d) return null
  const total = c.rows.reduce((s, r) => s + r.readings, 0)
  const avg = n => (n.length ? (n.reduce((s, r) => s + r.readings, 0) / n.length) : 0).toFixed(2)
  const cats = [...new Set(c.rows.map(r => r.category))].map(cat => {
    const rows = c.rows.filter(r => r.category === cat)
    return { category: cat, devices: rows.length, readings: rows.reduce((s, r) => s + r.readings, 0), average: +avg(rows) }
  }).sort((a, b) => b.average - a.average)
  return (
    <>
      <PageHead title="Average number of readings per device"
        sub="COUNT(READING) per device, including devices with no readings, averaged overall and per category">
        <SqlBox sql={c.sql} />
      </PageHead>
      <div className="stats">
        <div className="stat"><b>{avg(c.rows)}</b><span>avg readings per device</span></div>
        <div className="stat"><b>{total}</b><span>readings</span></div>
        <div className="stat"><b>{c.rows.length}</b><span>devices</span></div>
        <div className="stat"><b>{c.rows.filter(r => r.readings > 0).length}</b><span>devices with readings</span></div>
      </div>
      <Bars rows={cats} value="average" label={r => `${r.category} (${r.readings} / ${r.devices})`}
        fmt={v => Number(v).toFixed(2)} color={r => CAT_COLORS[r.category]} />
      <Table rows={c.rows} cols={[
        { k: 'did', label: 'DID', num: true }, { k: 'devname', label: 'Device' }, { k: 'category', label: 'Category' },
        { k: 'types', label: 'Reading types' }, { k: 'readings', label: '# Readings', num: true, render: r => <b>{r.readings}</b> },
      ]} />
      <h4>Average reading value per device and reading type</h4>
      <Table rows={d.rows} cols={[
        { k: 'did', label: 'DID', num: true }, { k: 'devname', label: 'Device' }, { k: 'category', label: 'Category' },
        { k: 'readingtype', label: 'Reading type' }, { k: 'readings', label: '# Readings', num: true },
        { k: 'average', label: 'Average', num: true, render: r => <b>{r.average}</b> },
        { k: 'min', label: 'Min', num: true }, { k: 'max', label: 'Max', num: true },
      ]} />
    </>
  )
}
// 4c. Top 10 devices by number of events
export function TopDevices() {
  const [d] = useLoad('/reports/top-devices')
  if (!d) return null
  return (
    <>
      <PageHead title="Top 10 devices by events" sub="Devices that generated the most events"><SqlBox sql={d.sql} /></PageHead>
      <Bars rows={d.rows} value="total_events" label={r => `#${r.did} ${r.devname}`} color={r => CAT_COLORS[r.category]} />
      <Table rows={d.rows} cols={[
        { k: 'rank', label: 'Rank', num: true, render: r => d.rows.indexOf(r) + 1 },
        { k: 'did', label: 'DID', num: true }, { k: 'devname', label: 'Device' }, { k: 'category', label: 'Category' },
        { k: 'hub', label: 'Hub' }, { k: 'customer', label: 'Customer' }, { k: 'total_events', label: 'Events', num: true },
      ]} />
    </>
  )
}

// 4d. Customers with the highest monthly cost
export function TopCost() {
  const [d] = useLoad('/reports/top-cost-customers')
  if (!d) return null
  return (
    <>
      <PageHead title="Customers by monthly cost" sub="SUM(PLAN.Cost) over all hubs a customer owns, highest first"><SqlBox sql={d.sql} /></PageHead>
      <Bars rows={d.rows} value="monthly_cost" label={r => r.name} fmt={money} />
      <Table rows={d.rows} cols={[
        { k: 'cid', label: 'CID', num: true }, { k: 'name', label: 'Customer' }, { k: 'hubs', label: 'Hubs', num: true },
        { k: 'plans', label: 'Plans' }, { k: 'monthly_cost', label: 'Monthly cost', num: true, render: r => <b>{money(r.monthly_cost)}</b> },
      ]} />
    </>
  )
}

// 4e. Number of automation rules per customer
export function RulesPerCustomer() {
  const [d] = useLoad('/reports/rules-per-customer')
  if (!d) return null
  return (
    <>
      <PageHead title="Rules per customer" sub="COUNT of rules on each customer's hubs (customers with 0 included)"><SqlBox sql={d.sql} /></PageHead>
      <Bars rows={d.rows} value="rules" label={r => r.name} />
      <Table rows={d.rows} cols={[
        { k: 'cid', label: 'CID', num: true }, { k: 'name', label: 'Customer' }, { k: 'rules', label: 'Rules', num: true },
      ]} />
    </>
  )
}
