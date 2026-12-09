import { useEffect, useState, useCallback } from 'react'

// ---- API helper ----
export async function api(path, method = 'GET', body) {
  const res = await fetch('/api' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || res.statusText)
  return data
}

export function useLoad(path, deps = []) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const reload = useCallback(() => {
    if (!path) return
    api(path).then(d => { setData(d); setError(null) }).catch(e => setError(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps])
  useEffect(() => { reload() }, [reload])
  return [data, reload, error]
}

// ---- Toast messages ----
let pushToast = () => {}
export const toast = (msg, kind = 'ok') => pushToast({ msg, kind, id: Math.random() })
export function Toasts() {
  const [list, setList] = useState([])
  pushToast = t => {
    setList(l => [...l, t])
    setTimeout(() => setList(l => l.filter(x => x.id !== t.id)), 4500)
  }
  return <div className="toasts">{list.map(t => <div key={t.id} className={'toast ' + t.kind}>{t.msg}</div>)}</div>
}
// runs an API call and reports success or the database error
export async function run(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r ?? true }
  catch (e) { toast(e.message, 'err'); return false }
}

// ---- Table ----
export function Table({ cols, rows, onRow, actions, empty = 'No rows', selected }) {
  if (!rows) return <p className="muted">Loading…</p>
  if (!rows.length) return <p className="muted">{empty}</p>
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{cols.map(c => <th key={c.k} className={c.num ? 'num' : ''}>{c.label}</th>)}{actions && <th />}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} onClick={onRow ? () => onRow(r) : undefined}
                className={(onRow ? 'click ' : '') + (selected && selected(r) ? 'sel' : '')}>
              {cols.map(c => <td key={c.k} className={c.num ? 'num' : ''}>{c.render ? c.render(r) : fmt(r[c.k])}</td>)}
              {actions && <td className="row-actions" onClick={e => e.stopPropagation()}>{actions(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
const fmt = v => v === null || v === undefined || v === '' ? <span className="muted">—</span> : String(v)

export const Status = ({ s }) => <span className={'pill ' + s}>{s}</span>
export const money = v => '$' + Number(v || 0).toFixed(2)

// ---- Modal form ----
export function Modal({ title, children, onClose, onSubmit, submitLabel = 'Save' }) {
  return (
    <div className="overlay" onMouseDown={onClose}>
      <form className="modal" onMouseDown={e => e.stopPropagation()}
            onSubmit={e => { e.preventDefault(); onSubmit() }}>
        <h3>{title}</h3>
        <div className="fields">{children}</div>
        <div className="modal-actions">
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button type="submit">{submitLabel}</button>
        </div>
      </form>
    </div>
  )
}

export function Field({ label, value, onChange, type = 'text', options, required, placeholder, step }) {
  return (
    <label className="field">
      <span>{label}{required && ' *'}</span>
      {options ? (
        <select value={value ?? ''} onChange={e => onChange(e.target.value)} required={required}>
          <option value="">— select —</option>
          {options.map(o => typeof o === 'object'
            ? <option key={o.value} value={o.value}>{o.label}</option>
            : <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input type={type} value={value ?? ''} step={step} placeholder={placeholder}
               onChange={e => onChange(e.target.value)} required={required} />
      )}
    </label>
  )
}

export const confirmDelete = what => window.confirm(`Remove ${what}? This cannot be undone.`)

export function PageHead({ title, sub, children }) {
  return (
    <div className="page-head">
      <div><h2>{title}</h2>{sub && <p className="muted">{sub}</p>}</div>
      <div className="head-actions">{children}</div>
    </div>
  )
}
