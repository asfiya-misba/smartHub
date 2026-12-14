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
2. **Start the API.** Put your MySQL login in `server/.env` (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `PORT`). Defaults: user `root`, no password, `localhost:3306`, database `SmartHomeHub`, API port 4000.
   ```bash
   cd server && npm install && npm start        # http://localhost:4000
   ```
3. **Start the React app** in a second terminal:
   ```bash
   cd client && npm install && npm run dev      # open http://localhost:5173
   ```
   Or build once (`npm run build`) and open http://localhost:4000, where Express serves the built app.
   Rebuild after every change to `client/src`, otherwise port 4000 shows the old version.

To reset the data at any time, run `schema.sql` and `seed.sql` again.

## Menu → API

| Menu | Endpoints |
|---|---|
| Home | `GET /api/summary` |
| 1 Device & Event | `GET/POST /api/devices`, `GET/PUT/DELETE /api/devices/:id`, `GET /api/device-status`, `GET /api/events?did=&month=`, `GET /api/event-months` |
| 2 Rule & Automation | `GET/POST /api/rules`, `GET/PUT/DELETE /api/rules/:id`, `GET /api/triggers`, `POST /api/rules/:id/triggers`, `DELETE /api/rules/:id/triggers/:tid`, `PUT /api/triggers/:id`, `POST /api/rules/:id/actions`, `DELETE /api/rules/:id/actions/:aid`, `PUT /api/actions/:id`, `GET /api/rules?cid=` |
| 3 Customer & Subscription | `GET/POST /api/customers`, `GET/PUT/DELETE /api/customers/:id`, `GET/POST /api/hubs`, `PUT/DELETE /api/hubs/:id`, `GET/POST /api/plans`, `PUT/DELETE /api/plans/:id` |
| 4 Reporting | `GET /api/reports/events-per-category-month`, `GET /api/reports/readings-per-device` (average readings per device), `GET /api/reports/avg-readings` (average reading values), `GET /api/reports/top-devices`, `GET /api/reports/top-cost-customers`, `GET /api/reports/rules-per-customer` |

The full list with request bodies is in `SmartHomeHub_API.docx`.
