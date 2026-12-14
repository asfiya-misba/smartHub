import { useState } from 'react'
import { api, useLoad, run, Table, Modal, Field, PageHead, confirmDelete } from '../ui'

// 2a + 2b. Query / add / update / remove rules, and manage their triggers and actions
export function Rules() {
  const [f, setF] = useState({ q: '', cid: '', hid: '' })
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString()
  const [rows, reload] = useLoad('/rules?' + qs)
  const [hubs] = useLoad('/hubs')
  const [customers] = useLoad('/customers')
  const [devices] = useLoad('/devices')
  const [edit, setEdit] = useState(null)
  const [sel, setSel] = useState(null)

  const set = k => v => setEdit(e => ({ ...e, [k]: v }))
  const hubOpts = (hubs || []).map(h => ({ value: h.hid, label: `${h.hid} · ${h.location} (${h.customer})` }))
  const devOpts = hid => (devices || []).filter(d => String(d.hid) === String(hid))
    .map(d => ({ value: d.did, label: `${d.did} · ${d.devname}` }))

  const save = async () => {
    const ok = await run(() => edit.rid ? api('/rules/' + edit.rid, 'PUT', edit) : api('/rules', 'POST', edit),
      edit.rid ? 'Rule updated' : 'Rule created')
    if (ok) { setEdit(null); reload(); if (ok.rid) setSel(ok.rid) }
  }
  const remove = async r => {
    if (confirmDelete(`rule ${r.rid} "${r.rname}"`) && await run(() => api('/rules/' + r.rid, 'DELETE'), 'Rule removed')) {
      if (sel === r.rid) setSel(null); reload()
    }
  }

  return (
    <>
      <PageHead title="Automation rules" sub="Click a rule to manage its triggers and actions">
        <button onClick={() => setEdit({})}>+ Add rule</button>
      </PageHead>
      <div className="filters">
        <input placeholder="Search rule name…" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} />
        <select value={f.cid} onChange={e => setF({ ...f, cid: e.target.value, hid: '' })}>
          <option value="">All customers</option>
          {(customers || []).map(c => <option key={c.cid} value={c.cid}>{c.cid} · {c.name}</option>)}
        </select>
        <select value={f.hid} onChange={e => setF({ ...f, hid: e.target.value })}>
          <option value="">All hubs</option>
          {hubOpts.filter(o => !f.cid || hubs.find(h => h.hid === o.value).cid === +f.cid)
            .map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <span className="muted">{rows?.length ?? 0} rules</span>
      </div>
      <div className={sel ? 'split' : ''}>
        <Table rows={rows} onRow={r => setSel(r.rid)} selected={r => r.rid === sel} cols={[
          { k: 'rid', label: 'RID', num: true },
          { k: 'rname', label: 'Rule' },
          { k: 'hub', label: 'Hub', render: r => `${r.hid} · ${r.hub}` },
          { k: 'customer', label: 'Customer' },
          { k: 'triggers', label: 'When (triggers)' },
          { k: 'actions', label: 'Then (actions)' },
        ]} actions={r => <>
          <button className="sm ghost" onClick={() => setEdit({ rid: r.rid, rname: r.rname, hid: r.hid })}>Edit</button>
          <button className="sm danger" onClick={() => remove(r)}>Remove</button>
        </>} />
        {sel && <RuleDetail rid={sel} devOpts={devOpts} onChange={reload} onClose={() => setSel(null)} />}
      </div>

      {edit && (
        <Modal title={edit.rid ? `Update rule ${edit.rid}` : 'Add rule'} onClose={() => setEdit(null)} onSubmit={save}>
          <Field label="Rule name" value={edit.rname} onChange={set('rname')} required />
          {edit.rid
            ? <label className="field"><span>Hub (fixed after creation)</span>
                <input value={hubOpts.find(o => String(o.value) === String(edit.hid))?.label ?? edit.hid} readOnly disabled /></label>
            : <Field label="Hub" value={edit.hid} onChange={set('hid')} options={hubOpts} required />}
          {!edit.rid && <>
            <p className="hint">A rule needs at least one trigger and one action. Devices must be on the rule's hub.</p>
            <Field label="Trigger condition" value={edit.condition} onChange={set('condition')} placeholder="e.g. Motion detected" required />
            <Field label="Trigger device (optional)" value={edit.tdid} onChange={set('tdid')} options={devOpts(edit.hid)} />
            <Field label="Action" value={edit.actiontype} onChange={set('actiontype')} placeholder="e.g. Turn on" required />
            <Field label="Action device" value={edit.adid} onChange={set('adid')} options={devOpts(edit.hid)} required />
          </>}
        </Modal>
      )}
    </>
  )
}

function RuleDetail({ rid, devOpts, onChange, onClose }) {
  const [rule, reload] = useLoad('/rules/' + rid)
  const [allTriggers, reloadT] = useLoad('/triggers')
  const [form, setForm] = useState(null)   // {kind:'trigger'|'action', ...}
  const refresh = () => { reload(); reloadT(); onChange() }
  if (!rule) return <div className="card detail">Loading…</div>

  const add = async () => {
    const path = `/rules/${rid}/${form.kind === 'trigger' ? 'triggers' : 'actions'}`
    if (await run(() => api(path, 'POST', form), `${form.kind === 'trigger' ? 'Trigger' : 'Action'} added`)) { setForm(null); refresh() }
  }
  const detach = async (kind, id) => {
    const single = (kind === 'triggers' ? rule.triggers : rule.actions).length === 1
    if (single) return run(() => Promise.reject(new Error(`A rule must keep at least one ${kind.slice(0, -1)}`)))
    if (await run(() => api(`/rules/${rid}/${kind}/${id}`, 'DELETE'), 'Removed from rule')) refresh()
  }
  const rename = async (kind, item) => {
    const field = kind === 'trigger' ? 'condition' : 'actiontype'
    const v = window.prompt(`New ${kind === 'trigger' ? 'condition' : 'action'}:`, item[field])
    if (v && await run(() => api(`/${kind}s/${item.tid || item.aid}`, 'PUT', { [field]: v }), 'Updated')) refresh()
  }
  const sharable = (allTriggers || []).filter(t => (t.did == null || t.hid === rule.hid) && !rule.triggers.some(x => x.tid === t.tid))

  return (
    <div className="card detail">
      <div className="card-head"><b>Rule {rule.rid} · {rule.rname}</b><button className="sm ghost" onClick={onClose}>✕</button></div>
      <p className="muted">Hub {rule.hid} · {rule.hub}</p>

      <h4>Triggers <small className="muted">(IS_ACTIVATED_BY)</small></h4>
      {rule.triggers.map(t => (
        <div key={t.tid} className="dev-line">
          <span className="tag">T{t.tid}</span>
          <span className="grow">{t.condition}<small className="muted"> {t.devname ? '· ' + t.devname : '· no device'}</small></span>
          <button className="sm ghost" onClick={() => rename('trigger', t)}>Edit</button>
          <button className="sm danger" onClick={() => detach('triggers', t.tid)}>✕</button>
        </div>
      ))}
      <button className="sm" onClick={() => setForm({ kind: 'trigger' })}>+ Trigger</button>

      <h4>Actions <small className="muted">(EXECUTES)</small></h4>
      {rule.actions.map(a => (
        <div key={a.aid} className="dev-line">
          <span className="tag">A{a.aid}</span>
          <span className="grow">{a.actiontype}<small className="muted"> → {a.devname}</small></span>
          <button className="sm ghost" onClick={() => rename('action', a)}>Edit</button>
          <button className="sm danger" onClick={() => detach('actions', a.aid)}>✕</button>
        </div>
      ))}
      <button className="sm" onClick={() => setForm({ kind: 'action' })}>+ Action</button>

      {form && (
        <Modal title={`Add ${form.kind} to rule ${rid}`} onClose={() => setForm(null)} onSubmit={add} submitLabel="Add">
          {form.kind === 'trigger' && <Field label="Reuse an existing trigger" value={form.tid}
            onChange={v => setForm({ ...form, tid: v })}
            options={sharable.map(t => ({ value: t.tid, label: `T${t.tid} · ${t.condition}${t.devname ? ' (' + t.devname + ')' : ''}` }))} />}
          {!form.tid && <>
            {form.kind === 'trigger'
              ? <Field label="…or new condition" value={form.condition} onChange={v => setForm({ ...form, condition: v })} required />
              : <Field label="Action" value={form.actiontype} onChange={v => setForm({ ...form, actiontype: v })} required />}
            <Field label={form.kind === 'trigger' ? 'Device (optional)' : 'Target device'} value={form.did}
              onChange={v => setForm({ ...form, did: v })} options={devOpts(rule.hid)} required={form.kind === 'action'} />
          </>}
        </Modal>
      )}
    </div>
  )
}

// 2c. Rules associated with a customer
export function CustomerRules() {
  const [customers] = useLoad('/customers')
  const [picked, setPicked] = useState('')
  // default to the first customer that exists (customer 1 may have been removed)
  const cid = picked || String(customers?.[0]?.cid ?? '')
  const [rows] = useLoad(cid ? '/rules?cid=' + cid : null)
  const c = (customers || []).find(x => String(x.cid) === cid)
  return (
    <>
      <PageHead title="Rules by customer" sub="All automation rules on hubs owned by a customer">
        <select value={cid} onChange={e => setPicked(e.target.value)}>
          {(customers || []).map(c => <option key={c.cid} value={c.cid}>{c.cid} · {c.name}</option>)}
        </select>
      </PageHead>
      {c && <p><b>{c.name}</b> <span className="muted">· {c.email} · {c.hubs} hub(s) · {rows?.length ?? 0} rule(s)</span></p>}
      <Table rows={rows} empty="This customer has no rules" cols={[
        { k: 'rid', label: 'RID', num: true },
        { k: 'rname', label: 'Rule' },
        { k: 'hub', label: 'Hub', render: r => `${r.hid} · ${r.hub}` },
        { k: 'triggers', label: 'When (triggers)' },
        { k: 'actions', label: 'Then (actions)' },
      ]} />
    </>
  )
}
