import { useLoad, Status, money } from '../ui'
import { CAT_COLORS } from './Reports'

const monthName = m => new Date(m + '-01T00:00').toLocaleString('en-US', { month: 'short', year: 'numeric' })

// Home page: summary numbers, two small charts, recent activity and the full menu
export function Dashboard({ go, menu }) {
  const [d] = useLoad('/summary')
  if (!d) return <p className="muted">Loading…</p>
  const c = d.counts
  const maxMonth = Math.max(...d.eventsByMonth.map(m => m.total), 1)
  const maxCat = Math.max(...d.byCategory.map(x => x.total), 1)

  return (
    <>
      <div className="page-head">
        <div><h2>Dashboard</h2><p className="muted">An overview of the SmartHomeHub database. Use the tabs above to open each menu.</p></div>
      </div>

      <div className="stats kpis">
        <button className="stat kpi menu-link" onClick={() => go('customers')}><div><b>{c.customers}</b><span>customers</span></div></button>
        <button className="stat kpi menu-link" onClick={() => go('subscriptions')}><div><b>{c.hubs}</b><span>hubs</span></div></button>
        <button className="stat kpi menu-link" onClick={() => go('devices')}><div><b>{c.devices}</b><span>devices</span><small>{c.active} active</small></div></button>
        <button className="stat kpi menu-link" onClick={() => go('events')}><div><b>{c.events}</b><span>events</span></div></button>
        <button className="stat kpi menu-link" onClick={() => go('rules')}><div><b>{c.rules}</b><span>automation rules</span></div></button>
        <button className="stat kpi menu-link" onClick={() => go('r-cost')}><div><b>{money(c.monthly_revenue)}</b><span>monthly plan revenue</span></div></button>
      </div>

      <div className="dash-grid">
        {/* events per month: one series, so one colour and no legend; value labels on each column */}
        <div className="card span-7">
          <div className="card-head"><h3>Events per month</h3><button className="sm ghost" onClick={() => go('r-events')}>By category →</button></div>
          <div className="colchart" role="img" aria-label="Events per month">
            {d.eventsByMonth.map(m => (
              <div key={m.month} className="col" title={`${monthName(m.month)}: ${m.total} events`}>
                <span className="colval">{m.total}</span>
                <span className="colbar" style={{ height: `${(100 * m.total) / maxMonth}%` }} />
              </div>
            ))}
          </div>
          <div className="collabels">{d.eventsByMonth.map(m => <span key={m.month}>{monthName(m.month)}</span>)}</div>
        </div>

        {/* devices by category: category colour = identity, every bar named and valued */}
        <div className="card span-5">
          <div className="card-head"><h3>Devices by category</h3><button className="sm ghost" onClick={() => go('devices')}>All devices →</button></div>
          <div className="bars">
            {d.byCategory.map(x => (
              <div key={x.category} className="bar-row" title={`${x.category}: ${x.total} devices`}>
                <span className="bar-label"><span className="swatch" style={{ background: CAT_COLORS[x.category] }} />{x.category}</span>
                <span className="bar-track"><span className="bar" style={{ width: `${(100 * x.total) / maxCat}%`, background: CAT_COLORS[x.category] }} /></span>
                <span className="bar-val">{x.total}</span>
              </div>
            ))}
          </div>
          <div className="status-row muted">
            <span><span className="dot active" /> {c.active} active</span>
            <span><span className="dot inactive" /> {c.inactive} inactive</span>
            <span><span className="dot offline" /> {c.offline} offline</span>
          </div>
        </div>

        <div className="card span-7 feed">
          <div className="card-head"><h3>Latest events</h3><button className="sm ghost" onClick={() => go('events')}>All events →</button></div>
          {d.recent.map(e => (
            <div key={`${e.did}-${e.eid}`} className="dev-line">
              <span className="swatch" style={{ background: CAT_COLORS[e.category] }} />
              <span className="grow">{e.description} <small>· {e.devname}</small></span>
              <small>{e.timestamp}</small>
            </div>
          ))}
        </div>

        <div className="card span-5">
          <div className="card-head"><h3>Needs attention</h3><button className="sm ghost" onClick={() => go('device-status')}>Device status →</button></div>
          {d.attention.length === 0 && <p className="muted">All devices are active.</p>}
          {d.attention.map(a => (
            <div key={a.did} className="dev-line">
              <span className="grow">{a.devname} <small className="muted">· {a.hub}</small></span>
              {a.battery != null && a.battery < 25 && <span className="pill inactive">battery {a.battery}%</span>}
              {a.status !== 'active' && <Status s={a.status} />}
            </div>
          ))}
        </div>
      </div>

      <h4>Main menu</h4>
      <div className="menu-grid">
        {menu.map((g, gi) => (
          <div key={g.group} className="card">
            <h3>{g.group}</h3>
            {g.items.map(([k, label], i) => (
              <button key={k} className="menu-link" onClick={() => go(k)}>
                <span className="tag">{gi + 1}.{i + 1}</span>{label}
              </button>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}