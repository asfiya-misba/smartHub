// SmartHomeHub REST API (Node + Express + MySQL 8)
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: +(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'SmartHomeHub',
  dateStrings: true,        // DATE / DATETIME come back as text, no time-zone shift
  decimalNumbers: true,     // DECIMAL columns come back as numbers
  connectionLimit: 10,
});

const db = (sql, params = []) => pool.query(sql, params).then(([rows]) => rows);

const app = express();
app.use(cors());
app.use(express.json());

// wraps async handlers and turns MySQL errors into readable 400 messages
const h = fn => (req, res) => fn(req, res).catch(err => {
  const map = {
    ER_DUP_ENTRY: 'Duplicate value: ' + err.sqlMessage,
    ER_NO_REFERENCED_ROW_2: 'Referential integrity: the referenced row does not exist',
    ER_ROW_IS_REFERENCED_2: 'Referential integrity: this row is still referenced (e.g. a plan used by a hub)',
    ER_CHECK_CONSTRAINT_VIOLATED: 'Check constraint failed: ' + err.sqlMessage,
    ER_BAD_NULL_ERROR: 'Missing required value: ' + err.sqlMessage,
    ER_TRUNCATED_WRONG_VALUE_FOR_FIELD: 'Invalid value: ' + err.sqlMessage,
  };
  if (err.code && !map[err.code]) console.error(err.code, err.sqlMessage);
  res.status(err.status || 400).json({ error: map[err.code] || err.sqlMessage || err.message });
});
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const tx = async fn => {
  const c = await pool.getConnection();
  const q = (sql, p = []) => c.query(sql, p).then(([r]) => r);
  try { await c.beginTransaction(); const r = await fn(q); await c.commit(); return r; }
  catch (e) { await c.rollback(); throw e; }
  finally { c.release(); }
};
const nul = v => (v === '' || v === undefined ? null : v);

/* ============================ 1. DEVICES & EVENTS ============================ */
const DEVICE_SELECT = `
  SELECT d.DID AS did, d.DevName AS devname, d.Status AS status, d.Category AS category, d.HID AS hid,
         h.Location AS hub, c.Name AS customer, c.CID AS cid,
         sc.Resolution AS resolution, sc.ViewField AS viewfield, sl.LockType AS locktype,
         sl.BatteryLevel AS batterylevel, t.MinTemp AS mintemp, t.MaxTemp AS maxtemp,
         (SELECT COUNT(*) FROM EVENT e WHERE e.DID = d.DID) AS events
  FROM DEVICE d JOIN HUB h ON h.HID = d.HID JOIN CUSTOMER c ON c.CID = h.CID
  LEFT JOIN S_CAMERA sc ON sc.DID = d.DID LEFT JOIN S_LOCK sl ON sl.DID = d.DID
  LEFT JOIN THERMOSTAT t ON t.DID = d.DID`;

app.get('/api/devices', h(async (req, res) => {
  const { q, category, status, hid, cid } = req.query;
  const where = [], p = [];
  if (q) { where.push('(d.DevName LIKE ? OR d.DID = ?)'); p.push(`%${q}%`, parseInt(q) || 0); }
  if (category) { where.push('d.Category = ?'); p.push(category); }
  if (status) { where.push('d.Status = ?'); p.push(status); }
  if (hid) { where.push('d.HID = ?'); p.push(hid); }
  if (cid) { where.push('c.CID = ?'); p.push(cid); }
  res.json(await db(`${DEVICE_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY d.DID`, p));
}));

app.get('/api/devices/:id', h(async (req, res) => {
  const [d] = await db(`${DEVICE_SELECT} WHERE d.DID = ?`, [req.params.id]);
  if (!d) throw bad('Device not found', 404);
  res.json(d);
}));

// Option A: the subclass row (S_CAMERA / S_LOCK / THERMOSTAT) that matches the category.
// Its composite FK (DID, Category) → DEVICE means the old row must go before Category changes.
const clearSubclass = async (q, did) => {
  for (const t of ['S_CAMERA', 'S_LOCK', 'THERMOSTAT']) await q(`DELETE FROM ${t} WHERE DID = ?`, [did]);
};
async function insertSubclass(q, did, b) {
  if (b.category === 'Camera')
    await q('INSERT INTO S_CAMERA (DID, Resolution, ViewField) VALUES (?,?,?)', [did, nul(b.resolution), nul(b.viewfield)]);
  if (b.category === 'Lock')
    await q('INSERT INTO S_LOCK (DID, LockType, BatteryLevel) VALUES (?,?,?)', [did, nul(b.locktype), nul(b.batterylevel)]);
  if (b.category === 'Thermostat')
    await q('INSERT INTO THERMOSTAT (DID, MinTemp, MaxTemp) VALUES (?,?,?)', [did, nul(b.mintemp), nul(b.maxtemp)]);
}

app.post('/api/devices', h(async (req, res) => {
  const b = req.body;
  const did = await tx(async q => {
    const r = await q('INSERT INTO DEVICE (DevName, Status, Category, HID) VALUES (?,?,?,?)',
      [b.devname, b.status || 'active', b.category, b.hid]);
    await insertSubclass(q, r.insertId, b);
    return r.insertId;
  });
  res.status(201).json({ did });
}));

app.put('/api/devices/:id', h(async (req, res) => {
  const b = req.body, did = req.params.id;
  await tx(async q => {
    const [cur] = await q('SELECT HID AS hid FROM DEVICE WHERE DID=? FOR UPDATE', [did]);
    if (!cur) throw bad('Device not found', 404);
    // same-hub rule: a device used by a rule's trigger or action cannot leave that rule's hub
    if (String(b.hid) !== String(cur.hid)) {
      const used = await q(`
        SELECT r.RID AS rid, r.RName AS rname FROM RULE_ r
        WHERE r.RID IN (SELECT i.RID FROM IS_ACTIVATED_BY i JOIN TRIGGER_ t ON t.TID = i.TID WHERE t.DID = ?)
           OR r.RID IN (SELECT x.RID FROM EXECUTES x JOIN ACTION a ON a.AID = x.AID WHERE a.DID = ?)
        ORDER BY r.RID`, [did, did]);
      if (used.length)
        throw bad(`Device ${did} cannot move to another hub: it is used by rule(s) ` +
          used.map(u => `${u.rid} "${u.rname}"`).join(', ') + '. Remove it from those rules first.');
    }
    await clearSubclass(q, did);
    await q('UPDATE DEVICE SET DevName=?, Status=?, Category=?, HID=? WHERE DID=?',
      [b.devname, b.status, b.category, b.hid, did]);
    await insertSubclass(q, did, b);
  });
  res.json({ ok: true });
}));

// events, readings, subclass row and actions cascade; triggers get DID = NULL.
// A rule whose only action(s) targeted this device would be left with no action,
// breaking EXECUTES (1,N), so those rules are removed in the same transaction.
app.delete('/api/devices/:id', h(async (req, res) => {
  const removedRules = await tx(async q => {
    const rules = await q(`
      SELECT r.RID AS rid, r.RName AS rname FROM RULE_ r
      WHERE EXISTS (SELECT 1 FROM EXECUTES x JOIN ACTION a ON a.AID = x.AID WHERE x.RID = r.RID AND a.DID = ?)
        AND NOT EXISTS (SELECT 1 FROM EXECUTES x JOIN ACTION a ON a.AID = x.AID WHERE x.RID = r.RID AND a.DID <> ?)`,
      [req.params.id, req.params.id]);
    const r = await q('DELETE FROM DEVICE WHERE DID=?', [req.params.id]);
    if (!r.affectedRows) throw bad('Device not found', 404);
    if (rules.length) await q('DELETE FROM RULE_ WHERE RID IN (?)', [rules.map(x => x.rid)]);
    await q('DELETE FROM TRIGGER_ WHERE TID NOT IN (SELECT TID FROM IS_ACTIVATED_BY)');
    await q('DELETE FROM ACTION WHERE AID NOT IN (SELECT AID FROM EXECUTES)');
    return rules;
  });
  res.json({ ok: true, removedRules });
}));

app.get('/api/device-status', h(async (req, res) => {
  res.json(await db(`
    SELECT d.DID AS did, d.DevName AS devname, d.Category AS category, d.Status AS status,
           h.HID AS hid, h.Location AS hub, c.Name AS customer,
           (SELECT DATE_FORMAT(MAX(e.\`TimeStamp\`), '%Y-%m-%d %H:%i') FROM EVENT e WHERE e.DID = d.DID) AS last_event
    FROM DEVICE d JOIN HUB h ON h.HID = d.HID JOIN CUSTOMER c ON c.CID = h.CID
    ORDER BY h.HID, d.DID`));
}));

app.get('/api/event-months', h(async (req, res) => {
  const rows = await db("SELECT DISTINCT DATE_FORMAT(`TimeStamp`, '%Y-%m') AS m FROM EVENT ORDER BY m");
  res.json(rows.map(r => r.m));
}));

app.get('/api/events', h(async (req, res) => {
  const { did, month, limit } = req.query;
  const where = [], p = [];
  if (did) { where.push('e.DID = ?'); p.push(did); }
  if (month) { where.push("DATE_FORMAT(e.`TimeStamp`, '%Y-%m') = ?"); p.push(month); }
  p.push(Math.min(+limit || 200, 1000));
  res.json(await db(`
    SELECT e.DID AS did, e.EID AS eid, DATE_FORMAT(e.\`TimeStamp\`, '%Y-%m-%d %H:%i') AS timestamp,
           e.Description AS description, d.DevName AS devname, d.Category AS category
    FROM EVENT e JOIN DEVICE d ON d.DID = e.DID
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY e.\`TimeStamp\` DESC LIMIT ?`, p));
}));

/* ========================= 2. RULES & AUTOMATION ========================= */
app.get('/api/rules', h(async (req, res) => {
  const { cid, hid, q } = req.query;
  const where = [], p = [];
  if (cid) { where.push('h.CID = ?'); p.push(cid); }
  if (hid) { where.push('r.HID = ?'); p.push(hid); }
  if (q) { where.push('r.RName LIKE ?'); p.push(`%${q}%`); }
  res.json(await db(`
    SELECT r.RID AS rid, r.RName AS rname, r.HID AS hid, h.Location AS hub, c.CID AS cid, c.Name AS customer,
      COALESCE((SELECT GROUP_CONCAT(t.\`Condition\` ORDER BY t.TID SEPARATOR '; ')
                FROM IS_ACTIVATED_BY i JOIN TRIGGER_ t ON t.TID = i.TID WHERE i.RID = r.RID), '') AS triggers,
      COALESCE((SELECT GROUP_CONCAT(CONCAT(a.ActionType, ' → ', d.DevName) ORDER BY a.AID SEPARATOR '; ')
                FROM EXECUTES x JOIN ACTION a ON a.AID = x.AID JOIN DEVICE d ON d.DID = a.DID
                WHERE x.RID = r.RID), '') AS actions
    FROM RULE_ r JOIN HUB h ON h.HID = r.HID JOIN CUSTOMER c ON c.CID = h.CID
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY r.RID`, p));
}));

app.get('/api/rules/:id', h(async (req, res) => {
  const id = req.params.id;
  const [rule] = await db(`SELECT r.RID AS rid, r.RName AS rname, r.HID AS hid, h.Location AS hub, h.CID AS cid
    FROM RULE_ r JOIN HUB h ON h.HID = r.HID WHERE r.RID = ?`, [id]);
  if (!rule) throw bad('Rule not found', 404);
  rule.triggers = await db(`SELECT t.TID AS tid, t.\`Condition\` AS \`condition\`, t.DID AS did, d.DevName AS devname
    FROM IS_ACTIVATED_BY i JOIN TRIGGER_ t ON t.TID = i.TID LEFT JOIN DEVICE d ON d.DID = t.DID
    WHERE i.RID = ? ORDER BY t.TID`, [id]);
  rule.actions = await db(`SELECT a.AID AS aid, a.ActionType AS actiontype, a.DID AS did, d.DevName AS devname
    FROM EXECUTES x JOIN ACTION a ON a.AID = x.AID JOIN DEVICE d ON d.DID = a.DID
    WHERE x.RID = ? ORDER BY a.AID`, [id]);
  res.json(rule);
}));

// business rule from D1/D2: a rule's triggers and actions must use devices on the rule's own hub
async function sameHub(q, rid, did) {
  if (did == null) return;
  const [x] = await q('SELECT (SELECT HID FROM RULE_ WHERE RID=?) AS rh, (SELECT HID FROM DEVICE WHERE DID=?) AS dh', [rid, did]);
  if (x.dh == null) throw bad(`Device ${did} does not exist`);
  if (x.rh !== x.dh) throw bad(`Device ${did} is on hub ${x.dh}, but rule ${rid} belongs to hub ${x.rh}`);
}

// a new rule is created together with its first trigger and first action,
// because EXECUTES and IS_ACTIVATED_BY are (1,N) on the RULE side
app.post('/api/rules', h(async (req, res) => {
  const b = req.body;
  if (!b.condition || !b.actiontype || !b.adid) throw bad('A rule needs at least one trigger and one action');
  const rid = await tx(async q => {
    const { insertId: rid } = await q('INSERT INTO RULE_ (RName, HID) VALUES (?,?)', [b.rname, b.hid]);
    const tdid = nul(b.tdid);
    await sameHub(q, rid, tdid);
    await sameHub(q, rid, b.adid);
    const { insertId: tid } = await q('INSERT INTO TRIGGER_ (`Condition`, DID) VALUES (?,?)', [b.condition, tdid]);
    const { insertId: aid } = await q('INSERT INTO ACTION (ActionType, DID) VALUES (?,?)', [b.actiontype, b.adid]);
    await q('INSERT INTO IS_ACTIVATED_BY (RID, TID) VALUES (?,?)', [rid, tid]);
    await q('INSERT INTO EXECUTES (RID, AID) VALUES (?,?)', [rid, aid]);
    return rid;
  });
  res.status(201).json({ rid });
}));

// only the name can change: every rule has an action on a device of its own hub,
// so moving a rule to another hub would always break the same-hub rule
app.put('/api/rules/:id', h(async (req, res) => {
  const { rname, hid } = req.body, rid = req.params.id;
  const [rule] = await db('SELECT HID AS hid FROM RULE_ WHERE RID=?', [rid]);
  if (!rule) throw bad('Rule not found', 404);
  if (hid != null && hid !== '' && String(hid) !== String(rule.hid))
    throw bad(`A rule's hub cannot be changed: rule ${rid}'s triggers and actions use devices on hub ${rule.hid}. ` +
      'Create a new rule on the other hub instead.');
  await pool.query('UPDATE RULE_ SET RName=? WHERE RID=?', [rname, rid]);
  res.json({ ok: true });
}));
app.delete('/api/rules/:id', h(async (req, res) => {
  const rid = req.params.id;
  await tx(async q => {
    const r = await q('DELETE FROM RULE_ WHERE RID=?', [rid]);
    if (!r.affectedRows) throw bad('Rule not found', 404);
    // triggers/actions used by no other rule would break their (1,N) participation, so remove them
    await q('DELETE FROM TRIGGER_ WHERE TID NOT IN (SELECT TID FROM IS_ACTIVATED_BY)');
    await q('DELETE FROM ACTION WHERE AID NOT IN (SELECT AID FROM EXECUTES)');
  });
  res.json({ ok: true });
}));

// triggers
app.get('/api/triggers', h(async (req, res) => res.json(await db(`
  SELECT t.TID AS tid, t.\`Condition\` AS \`condition\`, t.DID AS did, d.DevName AS devname, d.HID AS hid,
         (SELECT COUNT(*) FROM IS_ACTIVATED_BY i WHERE i.TID = t.TID) AS rules
  FROM TRIGGER_ t LEFT JOIN DEVICE d ON d.DID = t.DID ORDER BY t.TID`))));

app.post('/api/rules/:id/triggers', h(async (req, res) => {
  const rid = req.params.id;
  let { tid, condition, did } = req.body;
  did = nul(did);
  await tx(async q => {
    if (!tid) {
      await sameHub(q, rid, did);
      ({ insertId: tid } = await q('INSERT INTO TRIGGER_ (`Condition`, DID) VALUES (?,?)', [condition, did]));
    } else {
      const [t] = await q('SELECT DID AS did FROM TRIGGER_ WHERE TID=?', [tid]);
      if (!t) throw bad('Trigger not found', 404);
      await sameHub(q, rid, t.did);
    }
    await q('INSERT INTO IS_ACTIVATED_BY (RID, TID) VALUES (?,?)', [rid, tid]);
  });
  res.status(201).json({ ok: true });
}));
app.put('/api/triggers/:id', h(async (req, res) => {
  const [r] = await pool.query('UPDATE TRIGGER_ SET `Condition`=? WHERE TID=?', [req.body.condition, req.params.id]);
  if (!r.affectedRows) throw bad('Trigger not found', 404);
  res.json({ ok: true });
}));
app.delete('/api/rules/:id/triggers/:tid', h(async (req, res) => {
  const { id, tid } = req.params;
  await tx(async q => {
    const [{ n }] = await q('SELECT COUNT(*) AS n FROM IS_ACTIVATED_BY WHERE RID=?', [id]);
    if (n <= 1) throw bad('A rule must keep at least one trigger');
    await q('DELETE FROM IS_ACTIVATED_BY WHERE RID=? AND TID=?', [id, tid]);
    await q('DELETE FROM TRIGGER_ WHERE TID=? AND TID NOT IN (SELECT TID FROM IS_ACTIVATED_BY)', [tid]);
  });
  res.json({ ok: true });
}));

// actions
app.post('/api/rules/:id/actions', h(async (req, res) => {
  const rid = req.params.id;
  let { aid, actiontype, did } = req.body;
  await tx(async q => {
    if (!aid) {
      await sameHub(q, rid, nul(did));
      ({ insertId: aid } = await q('INSERT INTO ACTION (ActionType, DID) VALUES (?,?)', [actiontype, nul(did)]));
    } else {
      const [a] = await q('SELECT DID AS did FROM ACTION WHERE AID=?', [aid]);
      if (!a) throw bad('Action not found', 404);
      await sameHub(q, rid, a.did);
    }
    await q('INSERT INTO EXECUTES (RID, AID) VALUES (?,?)', [rid, aid]);
  });
  res.status(201).json({ ok: true });
}));
app.put('/api/actions/:id', h(async (req, res) => {
  const [r] = await pool.query('UPDATE ACTION SET ActionType=? WHERE AID=?', [req.body.actiontype, req.params.id]);
  if (!r.affectedRows) throw bad('Action not found', 404);
  res.json({ ok: true });
}));
app.delete('/api/rules/:id/actions/:aid', h(async (req, res) => {
  const { id, aid } = req.params;
  await tx(async q => {
    const [{ n }] = await q('SELECT COUNT(*) AS n FROM EXECUTES WHERE RID=?', [id]);
    if (n <= 1) throw bad('A rule must keep at least one action');
    await q('DELETE FROM EXECUTES WHERE RID=? AND AID=?', [id, aid]);
    await q('DELETE FROM ACTION WHERE AID=? AND AID NOT IN (SELECT AID FROM EXECUTES)', [aid]);
  });
  res.json({ ok: true });
}));

/* ===================== 3. CUSTOMERS & SUBSCRIPTIONS ===================== */
// status is derived: Active if at least one of the customer's devices is active
const CUSTOMER_SELECT = `
  SELECT c.CID AS cid, c.Name AS name, c.Address AS address, c.Email AS email,
    COUNT(DISTINCT h.HID) AS hubs,
    COUNT(DISTINCT d.DID) AS devices,
    COUNT(DISTINCT CASE WHEN d.Status = 'active' THEN d.DID END) AS active,
    COALESCE((SELECT SUM(p.Cost) FROM HUB h2 JOIN PLAN p ON p.PID = h2.PID WHERE h2.CID = c.CID), 0) AS monthly_cost,
    CASE WHEN COUNT(DISTINCT h.HID) = 0 THEN 'No subscription'
         WHEN COUNT(DISTINCT CASE WHEN d.Status = 'active' THEN d.DID END) > 0 THEN 'Active'
         ELSE 'Idle' END AS status
  FROM CUSTOMER c LEFT JOIN HUB h ON h.CID = c.CID LEFT JOIN DEVICE d ON d.HID = h.HID`;

app.get('/api/customers', h(async (req, res) => {
  const q = req.query.q;
  const where = q ? 'WHERE c.Name LIKE ? OR c.Email LIKE ? OR c.CID = ?' : '';
  res.json(await db(`${CUSTOMER_SELECT} ${where} GROUP BY c.CID ORDER BY c.CID`,
    q ? [`%${q}%`, `%${q}%`, parseInt(q) || 0] : []));
}));
app.get('/api/customers/:id', h(async (req, res) => {
  const [c] = await db(`${CUSTOMER_SELECT} WHERE c.CID = ? GROUP BY c.CID`, [req.params.id]);
  if (!c) throw bad('Customer not found', 404);
  c.subscriptions = await db(`SELECT h.HID AS hid, h.Location AS location, h.\`Date\` AS date,
      p.PID AS pid, p.PName AS pname, p.Cost AS cost,
      (SELECT COUNT(*) FROM DEVICE d WHERE d.HID = h.HID) AS devices
    FROM HUB h JOIN PLAN p ON p.PID = h.PID WHERE h.CID = ? ORDER BY h.HID`, [req.params.id]);
  res.json(c);
}));
app.post('/api/customers', h(async (req, res) => {
  const b = req.body;
  if (!b.pid) throw bad('Every customer needs at least one hub: choose a plan for the first hub');
  const cid = await tx(async q => {
    const r = await q('INSERT INTO CUSTOMER (Name, Address, Email) VALUES (?,?,?)', [b.name, nul(b.address), b.email]);
    await q('INSERT INTO HUB (Location, `Date`, CID, PID) VALUES (?, COALESCE(?, CURDATE()), ?, ?)',
      [b.location || 'Home', nul(b.date), r.insertId, b.pid]);
    return r.insertId;
  });
  res.status(201).json({ cid });
}));
app.put('/api/customers/:id', h(async (req, res) => {
  const b = req.body;
  const [r] = await pool.query('UPDATE CUSTOMER SET Name=?, Address=?, Email=? WHERE CID=?',
    [b.name, nul(b.address), b.email, req.params.id]);
  if (!r.affectedRows) throw bad('Customer not found', 404);
  res.json({ ok: true });
}));
app.delete('/api/customers/:id', h(async (req, res) => {
  await tx(async q => {
    const r = await q('DELETE FROM CUSTOMER WHERE CID=?', [req.params.id]);
    if (!r.affectedRows) throw bad('Customer not found', 404);
    await q('DELETE FROM TRIGGER_ WHERE TID NOT IN (SELECT TID FROM IS_ACTIVATED_BY)');
  });
  res.json({ ok: true });
}));

// plans
app.get('/api/plans', h(async (req, res) => res.json(await db(`
  SELECT p.PID AS pid, p.PName AS pname, p.Cost AS cost,
         (SELECT COUNT(*) FROM HUB h WHERE h.PID = p.PID) AS hubs
  FROM PLAN p ORDER BY p.Cost`))));
app.post('/api/plans', h(async (req, res) => {
  const [r] = await pool.query('INSERT INTO PLAN (PName, Cost) VALUES (?,?)', [req.body.pname, req.body.cost]);
  res.status(201).json({ pid: r.insertId });
}));
app.put('/api/plans/:id', h(async (req, res) => {
  const [r] = await pool.query('UPDATE PLAN SET PName=?, Cost=? WHERE PID=?', [req.body.pname, req.body.cost, req.params.id]);
  if (!r.affectedRows) throw bad('Plan not found', 404);
  res.json({ ok: true });
}));
app.delete('/api/plans/:id', h(async (req, res) => {
  const [r] = await pool.query('DELETE FROM PLAN WHERE PID=?', [req.params.id]);
  if (!r.affectedRows) throw bad('Plan not found', 404);
  res.json({ ok: true });
}));

// hubs = subscriptions (HUB.PID → PLAN)
app.get('/api/hubs', h(async (req, res) => res.json(await db(`
  SELECT h.HID AS hid, h.Location AS location, h.\`Date\` AS date, h.CID AS cid, c.Name AS customer,
         p.PID AS pid, p.PName AS pname, p.Cost AS cost
  FROM HUB h JOIN CUSTOMER c ON c.CID = h.CID JOIN PLAN p ON p.PID = h.PID ORDER BY h.HID`))));
app.post('/api/hubs', h(async (req, res) => {
  const b = req.body;
  const [r] = await pool.query('INSERT INTO HUB (Location, `Date`, CID, PID) VALUES (?, COALESCE(?, CURDATE()), ?, ?)',
    [b.location, nul(b.date), b.cid, b.pid]);
  res.status(201).json({ hid: r.insertId });
}));
app.put('/api/hubs/:id', h(async (req, res) => {
  const b = req.body;
  const [r] = await pool.query('UPDATE HUB SET Location = COALESCE(?, Location), PID = COALESCE(?, PID) WHERE HID = ?',
    [nul(b.location), nul(b.pid), req.params.id]);
  if (!r.affectedRows) throw bad('Hub not found', 404);
  res.json({ ok: true });
}));
app.delete('/api/hubs/:id', h(async (req, res) => {
  const [hub] = await db('SELECT CID AS cid FROM HUB WHERE HID=?', [req.params.id]);
  if (!hub) throw bad('Hub not found', 404);
  const [{ n }] = await db('SELECT COUNT(*) AS n FROM HUB WHERE CID=?', [hub.cid]);
  if (n <= 1) throw bad('A customer must keep at least one hub (HAS is 1,N). Remove the customer instead.');
  await tx(async q => {
    await q('DELETE FROM HUB WHERE HID=?', [req.params.id]);
    await q('DELETE FROM TRIGGER_ WHERE TID NOT IN (SELECT TID FROM IS_ACTIVATED_BY)');
  });
  res.json({ ok: true });
}));

/* ============================ HOME DASHBOARD ============================ */
app.get('/api/summary', h(async (req, res) => {
  const [counts] = await db(`
    SELECT (SELECT COUNT(*) FROM CUSTOMER) AS customers,
           (SELECT COUNT(*) FROM HUB) AS hubs,
           (SELECT COUNT(*) FROM DEVICE) AS devices,
           (SELECT COUNT(*) FROM DEVICE WHERE Status = 'active') AS active,
           (SELECT COUNT(*) FROM DEVICE WHERE Status = 'inactive') AS inactive,
           (SELECT COUNT(*) FROM DEVICE WHERE Status = 'offline') AS offline,
           (SELECT COUNT(*) FROM EVENT) AS events,
           (SELECT COUNT(*) FROM READING) AS readings,
           (SELECT COUNT(*) FROM RULE_) AS rules,
           (SELECT COALESCE(SUM(p.Cost), 0) FROM HUB h JOIN PLAN p ON p.PID = h.PID) AS monthly_revenue`);
  const eventsByMonth = await db(`
    SELECT DATE_FORMAT(\`TimeStamp\`, '%Y-%m') AS month, COUNT(*) AS total
    FROM EVENT GROUP BY month ORDER BY month`);
  const byCategory = await db(`
    SELECT Category AS category, COUNT(*) AS total
    FROM DEVICE GROUP BY Category ORDER BY total DESC, Category`);
  const recent = await db(`
    SELECT e.DID AS did, e.EID AS eid, DATE_FORMAT(e.\`TimeStamp\`, '%Y-%m-%d %H:%i') AS timestamp,
           e.Description AS description, d.DevName AS devname, d.Category AS category
    FROM EVENT e JOIN DEVICE d ON d.DID = e.DID
    ORDER BY e.\`TimeStamp\` DESC LIMIT 6`);
  const attention = await db(`
    SELECT d.DID AS did, d.DevName AS devname, d.Status AS status, h.Location AS hub,
           sl.BatteryLevel AS battery
    FROM DEVICE d JOIN HUB h ON h.HID = d.HID LEFT JOIN S_LOCK sl ON sl.DID = d.DID
    WHERE d.Status <> 'active' OR sl.BatteryLevel < 25
    ORDER BY (d.Status = 'offline') DESC, d.DID`);
  res.json({ counts, eventsByMonth, byCategory, recent, attention });
}));
/* ================================ 4. REPORTS ================================ */
const REPORTS = {
  'events-per-category-month': `
    SELECT d.Category AS category, DATE_FORMAT(e.\`TimeStamp\`, '%Y-%m') AS month, COUNT(*) AS total_events
    FROM EVENT e JOIN DEVICE d ON d.DID = e.DID
    GROUP BY d.Category, month
    ORDER BY month, d.Category`,
    // number of readings per device (devices with 0 readings included); the page
    // averages these counts overall and per category
    'readings-per-device': `
    SELECT d.DID AS did, d.DevName AS devname, d.Category AS category,
           COUNT(r.ReadID) AS readings,
           COALESCE(GROUP_CONCAT(DISTINCT r.ReadingType ORDER BY r.ReadingType SEPARATOR ', '), '') AS types
    FROM DEVICE d LEFT JOIN READING r ON r.DID = d.DID
    GROUP BY d.DID, d.DevName, d.Category
    ORDER BY readings DESC, d.DID`,
    'avg-readings': `
    SELECT d.DID AS did, d.DevName AS devname, d.Category AS category, r.ReadingType AS readingtype,
           COUNT(*) AS readings, ROUND(AVG(r.\`Value\`), 2) AS average,
           MIN(r.\`Value\`) AS min, MAX(r.\`Value\`) AS max
    FROM READING r JOIN DEVICE d ON d.DID = r.DID
    GROUP BY d.DID, d.DevName, d.Category, r.ReadingType
    ORDER BY d.DID, r.ReadingType`,
  'top-devices': `
    SELECT d.DID AS did, d.DevName AS devname, d.Category AS category, h.Location AS hub,
           c.Name AS customer, COUNT(*) AS total_events
    FROM DEVICE d JOIN EVENT e ON e.DID = d.DID
    JOIN HUB h ON h.HID = d.HID JOIN CUSTOMER c ON c.CID = h.CID
    GROUP BY d.DID, d.DevName, d.Category, h.Location, c.Name
    ORDER BY total_events DESC, d.DID
    LIMIT 10`,
  'top-cost-customers': `
    SELECT c.CID AS cid, c.Name AS name, COUNT(h.HID) AS hubs,
           GROUP_CONCAT(p.PName ORDER BY h.HID SEPARATOR ', ') AS plans, SUM(p.Cost) AS monthly_cost
    FROM CUSTOMER c JOIN HUB h ON h.CID = c.CID JOIN PLAN p ON p.PID = h.PID
    GROUP BY c.CID, c.Name
    ORDER BY monthly_cost DESC, c.CID`,
  'rules-per-customer': `
    SELECT c.CID AS cid, c.Name AS name, COUNT(r.RID) AS rules
    FROM CUSTOMER c LEFT JOIN HUB h ON h.CID = c.CID LEFT JOIN RULE_ r ON r.HID = h.HID
    GROUP BY c.CID, c.Name
    ORDER BY rules DESC, c.CID`,
};
app.get('/api/reports/:name', h(async (req, res) => {
  const sql = REPORTS[req.params.name];
  if (!sql) throw bad('Unknown report', 404);
  res.json({ sql: sql.trim().replace(/\n\s+/g, '\n'), rows: await db(sql) });
}));

// serve the built React app
const dist = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(dist));
app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`SmartHomeHub API on http://localhost:${PORT}`));
