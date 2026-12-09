import { useEffect, useState } from 'react'
import { Toasts } from './ui'
import { Dashboard } from './pages/Dashboard'
import { Devices, DeviceStatus, Events } from './pages/Devices'
import { Rules, CustomerRules } from './pages/Rules'
import { Customers, CustomerStatus, Subscriptions } from './pages/Customers'
import { EventsByCategory, AvgReadings, TopDevices, TopCost, RulesPerCustomer } from './pages/Reports'

// Main menu: four groups (shown as tabs), each with its sub-menu options (shown as sub-tabs)
export const MENU = [
  { group: '1. Device & Event Management', tab: 'Devices & Events', items: [
    ['devices', 'Query / add / update / remove devices', Devices],
    ['device-status', 'Device status', DeviceStatus],
    ['events', 'Device events', Events],
  ] },
  { group: '2. Rule & Automation Management', tab: 'Rules & Automation', items: [
    ['rules', 'Rules, triggers & actions', Rules],
    ['customer-rules', 'Rules by customer', CustomerRules],
  ] },
  { group: '3. Customer & Subscription Management', tab: 'Customers & Subscriptions', items: [
    ['customers', 'Query / add / update / remove customers', Customers],
    ['customer-status', 'Customer status', CustomerStatus],
    ['subscriptions', 'Subscriptions & plans', Subscriptions],
  ] },
  { group: '4. Reporting', tab: 'Reports', items: [
    ['r-events', 'Events per category per month', EventsByCategory],
    ['r-readings', 'Average number of readings per device', AvgReadings],
    ['r-top', 'Top 10 devices by events', TopDevices],
    ['r-cost', 'Highest monthly cost', TopCost],
    ['r-rules', 'Rules per customer', RulesPerCustomer],
  ] },
]
const PAGES = Object.fromEntries(MENU.flatMap(g => g.items.map(([k, , C]) => [k, C])))
const groupOf = page => MENU.findIndex(g => g.items.some(([k]) => k === page))

// remembered per browser; the app works the same if storage is unavailable
const load = (k, d) => { try { return localStorage.getItem(k) || d } catch { return d } }
const save = (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }

export default function App() {
  const read = () => window.location.hash.slice(1) || 'home'
  const [page, setPage] = useState(read)
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches
  const [theme, setTheme] = useState(() => load('shh-theme', prefersDark ? 'dark' : 'light'))
  const [size, setSize] = useState(() => load('shh-size', 'normal'))

  useEffect(() => {
    const f = () => setPage(read())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  useEffect(() => { document.documentElement.dataset.theme = theme; save('shh-theme', theme) }, [theme])
  useEffect(() => { document.documentElement.dataset.size = size; save('shh-size', size) }, [size])

  const go = k => { window.location.hash = k; window.scrollTo(0, 0) }
  const Page = PAGES[page]
  const gi = groupOf(page)

  return (
    <div className="app">
      <header className="top">
        <div className="top-row">
          <a className="brand" href="#home"><span className="logo">⌂</span> SmartHomeHub</a>
          <nav className="tabs" aria-label="Main menu">
            <button className={page === 'home' ? 'on' : ''} onClick={() => go('home')}>Home</button>
            {MENU.map((g, i) => (
              <button key={g.tab} className={gi === i ? 'on' : ''} onClick={() => go(g.items[0][0])}>
                <span className="num">{i + 1}</span>{g.tab}
              </button>
            ))}
          </nav>
          <div className="toggles">
            <button className={size === 'large' ? 'on' : ''} onClick={() => setSize(size === 'large' ? 'normal' : 'large')}
              title="Larger text for presenting">A+ Large text</button>
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Switch light / dark">
              {theme === 'dark' ? '☀ Light' : '☾ Dark'}
            </button>
          </div>
        </div>
      </header>

      {gi >= 0 && (
        <nav className="subtabs" aria-label={MENU[gi].group}>
          {MENU[gi].items.map(([k, label], i) => (
            <button key={k} className={page === k ? 'on' : ''} onClick={() => go(k)}>{gi + 1}.{i + 1} {label}</button>
          ))}
        </nav>
      )}

      <main>{Page ? <Page key={page} /> : <Dashboard go={go} menu={MENU} />}</main>
      <footer className="foot">CS 631 · Deliverable 3 · SmartHomeHub</footer>
      <Toasts />
    </div>
  )
}