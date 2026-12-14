import { useState } from 'react'
import { api, useLoad, run, toast, Table, Status, Modal, Field, PageHead, confirmDelete } from '../ui'

export const CATEGORIES = ['Camera', 'Lock', 'Thermostat', 'Sensor', 'Light']
export const STATUSES = ['active', 'inactive', 'offline']   // active = online

function details(d) {
  if (d.category === 'Camera') return `${d.resolution}, ${d.viewfield ?? '?'}° view`
  if (d.category === 'Lock') return `${d.locktype}, battery ${d.batterylevel}%`
  if (d.category === 'Thermostat') return `${d.mintemp}–${d.maxtemp} °C`
  return ''
}

// 1a. Query / add / update / remove devices
export function Devices() {
  const [f, setF] = useState({ q: '', category: '', status: '', hid: '' })
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString()
  const [rows, reload] = useLoad('/devices?' + qs)
  const [hubs] = useLoad('/hubs')
  const [edit, setEdit] = useState(null)

  const save = async () => {
    const ok = await run(() => edit.did ? api('/devices/' + edit.did, 'PUT', edit) : api('/devices', 'POST', edit),
      edit.did ? 'Device updated' : 'Device added')
    if (ok) { setEdit(null); reload() }
  }
  const remove = async d => {
    if (!confirmDelete(`device ${d.did} "${d.devname}" and its events, readings and actions ` +
        '(a rule whose only action uses this device is removed too)')) return
    const r = await run(() => api('/devices/' + d.did, 'DELETE'), 'Device removed')
    if (!r) return
    if (r.removedRules?.length)
      toast(`Also removed rule(s) left with no action: ${r.removedRules.map(x => `${x.rid} "${x.rname}"`).join(', ')}`)
    reload()
  }
  const set = k => v => setEdit(e => ({ ...e, [k]: v }))
  const hubOpts = (hubs || []).map(h => ({ value: h.hid, label: `${h.hid} · ${h.location} (${h.customer})` }))

  return (
    <>
      <PageHead title="Devices" sub="Query, add, update and remove devices">
        <button onClick={() => setEdit({ status: 'active' })}>+ Add device</button>
      </PageHead>
      <div className="filters">
        <input placeholder="Search name or ID…" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} />
        <select value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>
          <option value="">All categories</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}
        </select>
        <select value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>
          <option value="">All statuses</option>{STATUSES.map(c => <option key={c}>{c}</option>)}
        </select>
        <select value={f.hid} onChange={e => setF({ ...f, hid: e.target.value })}>
          <option value="">All hubs</option>{hubOpts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <span className="muted">{rows?.length ?? 0} devices</span>
      </div>
      <Table rows={rows} cols={[
        { k: 'did', label: 'DID', num: true },
        { k: 'devname', label: 'Name' },
        { k: 'category', label: 'Category' },
        { k: 'status', label: 'Status', render: d => <Status s={d.status} /> },
        { k: 'hub', label: 'Hub', render: d => `${d.hid} · ${d.hub}` },
        { k: 'customer', label: 'Customer' },
        { k: 'x', label: 'Subclass details', render: details },
        { k: 'events', label: 'Events', num: true },
      ]} actions={d => <>
        <button className="sm ghost" onClick={() => setEdit({ ...d })}>Edit</button>
        <button className="sm danger" onClick={() => remove(d)}>Remove</button>
      </>} />

      {edit && (
        <Modal title={edit.did ? `Update device ${edit.did}` : 'Add device'} onClose={() => setEdit(null)} onSubmit={save}>
          <Field label="Device name" value={edit.devname} onChange={set('devname')} required />
          <Field label="Hub" value={edit.hid} onChange={set('hid')} options={hubOpts} required />
          <Field label="Category" value={edit.category} onChange={set('category')} options={CATEGORIES} required />
          <Field label="Status" value={edit.status} onChange={set('status')} options={STATUSES} required />
          {edit.category === 'Camera' && <>
            <Field label="Resolution" value={edit.resolution} onChange={set('resolution')} options={['720p', '1080p', '2K', '4K']} required />
            <Field label="Field of view (°)" type="number" value={edit.viewfield} onChange={set('viewfield')} />
          </>}
          {edit.category === 'Lock' && <>
            <Field label="Lock type" value={edit.locktype} onChange={set('locktype')} options={['Deadbolt', 'Keypad', 'Smart Latch', 'Fingerprint']} required />
            <Field label="Battery level (0–100)" type="number" value={edit.batterylevel} onChange={set('batterylevel')} />
          </>}
          {edit.category === 'Thermostat' && <>
            <Field label="Min temp (°C)" type="number" step="0.1" value={edit.mintemp} onChange={set('mintemp')} required />
            <Field label="Max temp (°C)" type="number" step="0.1" value={edit.maxtemp} onChange={set('maxtemp')} required />
          </>}
        </Modal>
      )}
    </>
  )
}

// 1b. Device status (online/offline, category, hub)
export function DeviceStatus() {
  const [rows] = useLoad('/device-status')
  const [cat, setCat] = useState('')
  const list = (rows || []).filter(r => !cat || r.category === cat)
  const count = s => list.filter(r => r.status === s).length
  const byHub = {}
  list.forEach(r => { (byHub[r.hid] ||= { hub: r.hub, customer: r.customer, devices: [] }).devices.push(r) })

  return (
    <>
      <PageHead title="Device status" sub="Status of every device (active = online), grouped by hub">
        <select value={cat} onChange={e => setCat(e.target.value)}>
          <option value="">All categories</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}
        </select>
      </PageHead>
      <div className="stats">
        <div className="stat"><b>{list.length}</b><span>devices</span></div>
        <div className="stat active"><b>{count('active')}</b><span>active (online)</span></div>
        <div className="stat offline"><b>{count('offline')}</b><span>offline</span></div>
        <div className="stat inactive"><b>{count('inactive')}</b><span>inactive</span></div>
      </div>
      <div className="hub-grid">
        {Object.entries(byHub).map(([hid, g]) => (
          <div key={hid} className="card">
            <div className="card-head"><b>Hub {hid} · {g.hub}</b><span className="muted">{g.customer}</span></div>
            {g.devices.map(d => (
              <div key={d.did} className="dev-line">
                <span className={'dot ' + d.status} />
                <span className="grow">{d.devname}<small className="muted"> #{d.did} · {d.category}</small></span>
                <Status s={d.status} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}

// 1c. Events generated by devices
export function Events() {
  const [devices] = useLoad('/devices')
  const [did, setDid] = useState('')
  const [month, setMonth] = useState('')
  const qs = new URLSearchParams(Object.entries({ did, month, limit: 300 }).filter(([, v]) => v)).toString()
  const [rows] = useLoad('/events?' + qs)
  const [months] = useLoad('/event-months')

  return (
    <>
      <PageHead title="Device events" sub="Events generated by devices (newest first)" />
      <div className="filters">
        <select value={did} onChange={e => setDid(e.target.value)}>
          <option value="">All devices</option>
          {(devices || []).map(d => <option key={d.did} value={d.did}>{d.did} · {d.devname} ({d.events})</option>)}
        </select>
        <select value={month} onChange={e => setMonth(e.target.value)}>
          <option value="">All months</option>{(months || []).map(m => <option key={m}>{m}</option>)}
        </select>
        <span className="muted">{rows?.length ?? 0} events shown (max 300)</span>
      </div>
      <Table rows={rows} cols={[
        { k: 'timestamp', label: 'Time' },
        { k: 'did', label: 'DID', num: true },
        { k: 'eid', label: 'EID', num: true },
        { k: 'devname', label: 'Device' },
        { k: 'category', label: 'Category' },
        { k: 'description', label: 'Description' },
      ]} />
    </>
  )
}
