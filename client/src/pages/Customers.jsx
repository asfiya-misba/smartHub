import { useState } from 'react'
import { api, useLoad, run, Table, Status, Modal, Field, PageHead, confirmDelete, money } from '../ui'

const statusPill = s => <span className={'pill ' + (s === 'Active' ? 'active' : s === 'Idle' ? 'inactive' : 'offline')}>{s}</span>

// 3a. Query / add / update / remove customers
export function Customers() {
  const [q, setQ] = useState('')
  const [rows, reload] = useLoad('/customers?q=' + encodeURIComponent(q))
  const [plans] = useLoad('/plans')
  const [edit, setEdit] = useState(null)
  const set = k => v => setEdit(e => ({ ...e, [k]: v }))

  const save = async () => {
    const ok = await run(() => edit.cid ? api('/customers/' + edit.cid, 'PUT', edit) : api('/customers', 'POST', edit),
      edit.cid ? 'Customer updated' : 'Customer added with first hub')
    if (ok) { setEdit(null); reload() }
  }
  const remove = async c => {
    if (confirmDelete(`customer ${c.cid} "${c.name}" with all hubs, devices and rules`) &&
        await run(() => api('/customers/' + c.cid, 'DELETE'), 'Customer removed')) reload()
  }

  return (
    <>
      <PageHead title="Customers" sub="Query, add, update and remove customers">
        <button onClick={() => setEdit({ location: 'Home' })}>+ Add customer</button>
      </PageHead>
      <div className="filters">
        <input placeholder="Search name, email or ID…" value={q} onChange={e => setQ(e.target.value)} />
        <span className="muted">{rows?.length ?? 0} customers</span>
      </div>
      <Table rows={rows} cols={[
        { k: 'cid', label: 'CID', num: true },
        { k: 'name', label: 'Name' },
        { k: 'email', label: 'Email' },
        { k: 'address', label: 'Address' },
        { k: 'hubs', label: 'Hubs', num: true },
        { k: 'devices', label: 'Devices', num: true },
        { k: 'monthly_cost', label: 'Monthly cost', num: true, render: c => money(c.monthly_cost) },
        { k: 'status', label: 'Status', render: c => statusPill(c.status) },
      ]} actions={c => <>
        <button className="sm ghost" onClick={() => setEdit({ cid: c.cid, name: c.name, email: c.email, address: c.address })}>Edit</button>
        <button className="sm danger" onClick={() => remove(c)}>Remove</button>
      </>} />

      {edit && (
        <Modal title={edit.cid ? `Update customer ${edit.cid}` : 'Add customer'} onClose={() => setEdit(null)} onSubmit={save}>
          <Field label="Name" value={edit.name} onChange={set('name')} required />
          <Field label="Email (unique)" type="email" value={edit.email} onChange={set('email')} required />
          <Field label="Address" value={edit.address} onChange={set('address')} />
          {!edit.cid && <>
            <p className="hint">Every customer has at least one hub, so a first hub subscription is created too.</p>
            <Field label="Hub location" value={edit.location} onChange={set('location')} required />
            <Field label="Service plan" value={edit.pid} onChange={set('pid')} required
              options={(plans || []).map(p => ({ value: p.pid, label: `${p.pname} (${money(p.cost)}/mo)` }))} />
          </>}
        </Modal>
      )}
    </>
  )
}

// 3b. Customer status
export function CustomerStatus() {
  const [customers] = useLoad('/customers')
  const [picked, setPicked] = useState('')
  // default to the first customer that exists (customer 1 may have been removed)
  const cid = picked || String(customers?.[0]?.cid ?? '')
  const [c] = useLoad(cid ? '/customers/' + cid : null)
  const [devices] = useLoad(cid ? '/devices?cid=' + cid : null)
  return (
    <>
      <PageHead title="Customer status" sub="Status is derived: Active if at least one device is active (online), otherwise Idle">
        <select value={cid} onChange={e => setPicked(e.target.value)}>
          {(customers || []).map(c => <option key={c.cid} value={c.cid}>{c.cid} · {c.name}</option>)}
        </select>
      </PageHead>
      {c && <>
        <div className="card profile">
          <div><h3>{c.name} {statusPill(c.status)}</h3><p className="muted">{c.email} · {c.address}</p></div>
        </div>
        <div className="stats">
          <div className="stat"><b>{c.hubs}</b><span>hubs</span></div>
          <div className="stat"><b>{c.devices}</b><span>devices</span></div>
          <div className="stat active"><b>{c.active}</b><span>active devices</span></div>
          <div className="stat"><b>{money(c.monthly_cost)}</b><span>monthly cost</span></div>
        </div>
        <h4>Subscriptions</h4>
        <Table rows={c.subscriptions} cols={[
          { k: 'hid', label: 'HID', num: true }, { k: 'location', label: 'Hub location' },
          { k: 'date', label: 'Installed' }, { k: 'pname', label: 'Plan' },
          { k: 'cost', label: 'Cost', num: true, render: s => money(s.cost) }, { k: 'devices', label: 'Devices', num: true },
        ]} />
        <h4>Devices</h4>
        <Table rows={devices} cols={[
          { k: 'did', label: 'DID', num: true }, { k: 'devname', label: 'Device' }, { k: 'category', label: 'Category' },
          { k: 'hub', label: 'Hub' }, { k: 'status', label: 'Status', render: d => <Status s={d.status} /> },
        ]} />
      </>}
    </>
  )
}

// 3c. Manage subscriptions (HUB → PLAN) and service plans
export function Subscriptions() {
  const [hubs, reloadHubs] = useLoad('/hubs')
  const [plans, reloadPlans] = useLoad('/plans')
  const [customers] = useLoad('/customers')
  const [edit, setEdit] = useState(null)   // hub subscription form
  const [plan, setPlan] = useState(null)   // plan form
  const planOpts = (plans || []).map(p => ({ value: p.pid, label: `${p.pname} (${money(p.cost)}/mo)` }))
  const reload = () => { reloadHubs(); reloadPlans() }

  const saveHub = async () => {
    const ok = await run(() => edit.hid ? api('/hubs/' + edit.hid, 'PUT', edit) : api('/hubs', 'POST', edit),
      edit.hid ? 'Subscription changed' : 'Subscription added')
    if (ok) { setEdit(null); reload() }
  }
  const cancel = async h => {
    if (confirmDelete(`hub ${h.hid} (${h.location}) and its devices and rules`) &&
        await run(() => api('/hubs/' + h.hid, 'DELETE'), 'Subscription cancelled')) reload()
  }
  const savePlan = async () => {
    const ok = await run(() => plan.pid ? api('/plans/' + plan.pid, 'PUT', plan) : api('/plans', 'POST', plan), 'Plan saved')
    if (ok) { setPlan(null); reload() }
  }
  const removePlan = async p => {
    if (confirmDelete(`plan "${p.pname}"`) && await run(() => api('/plans/' + p.pid, 'DELETE'), 'Plan removed')) reload()
  }

  return (
    <>
      <PageHead title="Subscriptions" sub="Each hub subscribes to one service plan">
        <button onClick={() => setEdit({})}>+ New subscription</button>
      </PageHead>
      <Table rows={hubs} cols={[
        { k: 'hid', label: 'HID', num: true }, { k: 'location', label: 'Hub' },
        { k: 'customer', label: 'Customer', render: h => `${h.cid} · ${h.customer}` },
        { k: 'date', label: 'Installed' }, { k: 'pname', label: 'Plan' },
        { k: 'cost', label: 'Cost / month', num: true, render: h => money(h.cost) },
      ]} actions={h => <>
        <button className="sm ghost" onClick={() => setEdit({ hid: h.hid, location: h.location, pid: h.pid })}>Change plan</button>
        <button className="sm danger" onClick={() => cancel(h)}>Cancel</button>
      </>} />

      <PageHead title="Service plans">
        <button className="ghost" onClick={() => setPlan({})}>+ Add plan</button>
      </PageHead>
      <Table rows={plans} cols={[
        { k: 'pid', label: 'PID', num: true }, { k: 'pname', label: 'Plan' },
        { k: 'cost', label: 'Cost / month', num: true, render: p => money(p.cost) }, { k: 'hubs', label: 'Hubs subscribed', num: true },
      ]} actions={p => <>
        <button className="sm ghost" onClick={() => setPlan({ ...p })}>Edit</button>
        <button className="sm danger" onClick={() => removePlan(p)}>Remove</button>
      </>} />

      {edit && (
        <Modal title={edit.hid ? `Change plan for hub ${edit.hid}` : 'New subscription (new hub)'} onClose={() => setEdit(null)} onSubmit={saveHub}>
          {!edit.hid && <Field label="Customer" value={edit.cid} onChange={v => setEdit({ ...edit, cid: v })} required
            options={(customers || []).map(c => ({ value: c.cid, label: `${c.cid} · ${c.name}` }))} />}
          <Field label="Hub location" value={edit.location} onChange={v => setEdit({ ...edit, location: v })} required />
          {!edit.hid && <Field label="Installation date" type="date" value={edit.date} onChange={v => setEdit({ ...edit, date: v })} />}
          <Field label="Service plan" value={edit.pid} onChange={v => setEdit({ ...edit, pid: v })} options={planOpts} required />
        </Modal>
      )}
      {plan && (
        <Modal title={plan.pid ? `Update plan ${plan.pid}` : 'Add plan'} onClose={() => setPlan(null)} onSubmit={savePlan}>
          <Field label="Plan name" value={plan.pname} onChange={v => setPlan({ ...plan, pname: v })} required />
          <Field label="Cost per month (≥ 0)" type="number" step="0.01" value={plan.cost} onChange={v => setPlan({ ...plan, cost: v })} required />
        </Modal>
      )}
    </>
  )
}
