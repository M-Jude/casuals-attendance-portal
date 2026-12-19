// The Express app: API routes and middleware, with no listener or timers.
// server.js runs it on Windows Server; api/index.js runs it on Vercel.
require('dotenv').config();
const express = require('express');

const app = express();

// Client IP addresses for the audit log. Behind a reverse proxy (IIS, nginx,
// or Vite's dev proxy) the real address is in X-Forwarded-For, which is only
// believed from a trusted hop. Default: loopback, i.e. a proxy on this same
// machine. Set TRUST_PROXY to a hop count, an address/subnet, or "false".
// On Vercel the platform's edge is the proxy, so its X-Forwarded-For is trusted.
const trustProxy = process.env.TRUST_PROXY ?? (process.env.VERCEL ? 'true' : 'loopback');
app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy === 'true' ? true : trustProxy === 'false' ? false : trustProxy);

app.use(express.json());

// Liveness probe for the deploy script — registered before the routers so
// it never goes through their auth middleware.
app.get('/api/health', (req, res) => res.json({ ok: true }));

// Scheduled jobs over HTTP for Vercel (refused unless CRON_SECRET is set).
app.use('/api', require('./routes/cron'));

app.use('/api', require('./middleware/auditTrail'));         // audit log: every change, download and sign-in

app.use('/api/auth', require('./routes/auth'));             // POST /login, GET /me
app.use('/api', require('./routes/users'));                // accounts (System Admin, HR)
app.use('/api', require('./routes/attendance'));           // POST /attendance/sync, GET /attendance (raw punches)
app.use('/api', require('./routes/attendanceExport'));     // GET /attendance/export
app.use('/api', require('./routes/attendanceSummary'));    // GET /attendance/summary, /attendance/punches
app.use('/api', require('./routes/punches'));              // POST /punches/:id/set-aside, /punches/:id/restore
app.use('/api', require('./routes/attendanceReport'));     // GET /attendance/report.pdf
app.use('/api', require('./routes/reports'));              // report catalog + GET /reports/:type (json, csv, xlsx, pdf)
app.use('/api', require('./routes/myAttendance'));         // GET /me/attendance (the account holder's own shifts)
app.use('/api', require('./routes/live'));                 // GET /live (who's in on a crew's current shift)
app.use('/api', require('./routes/shifts'));               // shift rules
app.use('/api', require('./routes/schedules'));            // crews, rotations, worker schedules, exceptions, pattern review
app.use('/api', require('./routes/approvals'));            // shift approvals
app.use('/api', require('./routes/notifications'));        // in-app notifications
app.use('/api', require('./routes/audit'));                // audit log (System Admin, Auditor)
app.use('/api', require('./routes/system'));               // GET /system/status (System Admin, Auditor)
app.use('/api', require('./routes/overview'));             // GET /overview (Director, HR, System Admin, Auditor)

// Unhandled errors become a JSON 500 instead of Express's HTML page.
app.use('/api', (err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
