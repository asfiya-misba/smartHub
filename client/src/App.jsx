import { useEffect, useState } from 'react'
import { Toasts } from './ui'
import { Devices, DeviceStatus, Events } from './pages/Devices'
import { Rules, CustomerRules } from './pages/Rules'
import { Customers, CustomerStatus, Subscriptions } from './pages/Customers'
import { EventsByCategory, AvgReadings, TopDevices, TopCost, RulesPerCustomer } from './pages/Reports'

// Main menu: four groups, each with its sub-menu options
export const MENU = [
  { group: '1. Device & Event Management', items: [
    ['devices', 'Query / add / update / remove devices', Devices],
    ['device-status', 'Device status', DeviceStatus],
    ['events', 'Device events', Events],
  ] },
  { group: '2. Rule & Automation Management', items: [
    ['rules', 'Rules, triggers & actions', Rules],
    ['customer-rules', 'Rules by customer', CustomerRules],
  ] },
  { group: '3. Customer & Subscription Management', items: [
    ['customers', 'Query / add / update / remove customers', Customers],
    ['customer-status', 'Customer status', CustomerStatus],
    ['subscriptions', 'Subscriptions & plans', Subscriptions],
  ] },
  { group: '4. Reporting', items: [
    ['r-events', 'Events per category per month', EventsByCategory],
    ['r-readings', 'Average readings per device', AvgReadings],
    ['r-top', 'Top 10 devices by events', TopDevices],
    ['r-cost', 'Highest monthly cost', TopCost],
    ['r-rules', 'Rules per customer', RulesPerCustomer],
  ] },
]
const PAGES = Object.fromEntries(MENU.flatMap(g => g.items.map(([k, , C]) => [k, C])))

function Home({ go }) {
  return (
    <>
      <div className="page-head"><div><h2>Main menu</h2><p className="muted">Choose an option. The sidebar is available on every screen.</p></div></div>
      <div className="menu-grid">
        {MENU.map(g => (
          <div key={g.group} className="card menu-card">
            <h3>{g.group}</h3>
            {g.items.map(([k, label], i) => (
              <button key={k} className="menu-link" onClick={() => go(k)}>
                <span className="tag">{g.group[0]}.{i + 1}</span>{label}
              </button>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}

export default function App() {
  const read = () => window.location.hash.slice(1) || 'home'
  const [page, setPage] = useState(read)
  useEffect(() => {
    const f = () => setPage(read())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const go = k => { window.location.hash = k }
  const Page = PAGES[page]

  return (
    <div className="app">
      <aside>
        <a className="brand" href="#home"><span className="logo">⌂</span> SmartHomeHub</a>
        <button className={'nav-home ' + (page === 'home' ? 'on' : '')} onClick={() => go('home')}>Main menu</button>
        {MENU.map(g => (
          <nav key={g.group}>
            <div className="nav-group">{g.group}</div>
            {g.items.map(([k, label]) => (
              <button key={k} className={page === k ? 'on' : ''} onClick={() => go(k)}>{label}</button>
            ))}
          </nav>
        ))}
        <div className="foot muted">CS 631 · Deliverable 3</div>
      </aside>
      <main>{Page ? <Page key={page} /> : <Home go={go} />}</main>
      <Toasts />
    </div>
  )
}
