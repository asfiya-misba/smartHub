# SmartHomeHub – CS 631 Project Deliverable 3

Asfiya Misba (am4499) · Nistha Chauhan (nhc27)

A menu-driven web application for the SmartHomeHub database.
**Stack:** MySQL 8.0 · Node.js 18+ / Express · React 19 (Vite)

```
smarthomehub/
├── db/
│   ├── schema.sql      creates database SmartHomeHub: tables, primary/secondary/foreign keys, checks
│   └── seed.sql        sample data from our Deliverable 2 script
├── server/index.js     Express REST API (all SQL lives here)
└── client/src/         React UI: App.jsx (menu), pages/Devices, Rules, Customers, Reports
```

## Run it

1. **Create the database** (MySQL must be running):
   ```bash
   mysql -u root -p < db/schema.sql
   mysql -u root -p < db/seed.sql
   ```
   (Or open both files in MySQL Workbench and run them in order.)
2. **Start the API** (defaults: user `root`, password `root`, `localhost:3306`; override with `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, e.g. `DB_PASSWORD=mypass npm start`):
   ```bash
   cd server && npm install && npm start        # http://localhost:4000
   ```
3. **Start the React app** in a second terminal:
   ```bash
   cd client && npm install && npm run dev      # open http://localhost:5173
   ```
   Or build once (`npm run build`) and open http://localhost:4000, where Express serves the built app.

To reset the data at any time, run `schema.sql` and `seed.sql` again.

## Menu → API

| Menu | Endpoints |
|---|---|
| 1 Device & Event | `GET/POST /api/devices`, `PUT/DELETE /api/devices/:id`, `GET /api/device-status`, `GET /api/events?did=&month=` |
| 2 Rule & Automation | `GET/POST /api/rules`, `PUT/DELETE /api/rules/:id`, `POST/DELETE /api/rules/:id/triggers[/:tid]`, `POST/DELETE /api/rules/:id/actions[/:aid]`, `PUT /api/triggers/:id`, `PUT /api/actions/:id`, `GET /api/rules?cid=` |
| 3 Customer & Subscription | `GET/POST /api/customers`, `GET/PUT/DELETE /api/customers/:id`, `GET/POST/PUT/DELETE /api/hubs`, `GET/POST/PUT/DELETE /api/plans` |
| 4 Reporting | `GET /api/reports/{events-per-category-month, avg-readings, top-devices, top-cost-customers, rules-per-customer}` |
