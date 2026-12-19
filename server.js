require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cron = require('node-cron');
const app = require('./app');
const { runSyncAndSummaries, runApprovalJobs, runLiveSync, runProfiling, runWeeklyDigest } = require('./services/scheduledJobs');

// In production the built React app (`npm run build` → dist/) is served from
// here too, so the portal and API share one origin. In development Vite
// serves the frontend instead and dist/ doesn't exist.
const DIST = path.join(__dirname, 'dist');
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(DIST, 'index.html')));
}

const PORT = process.env.PORT || 4000;
// HOST=127.0.0.1 in production keeps the API reachable only through the
// reverse proxy on this machine; unset, it listens on every interface.
app.listen(PORT, process.env.HOST, () => {
  console.log(`Casuals attendance portal API listening on port ${PORT}`);
});

const EAT = { timezone: 'Africa/Kampala' };

function logFailure(label) {
  return (err) => console.error(`${label} failed:`, err);
}

// Sync + recompute hourly, plus once on startup so data isn't stale until
// the first scheduled tick.
cron.schedule('0 * * * *', () => { runSyncAndSummaries().catch(logFailure('Scheduled sync/compute')); }, EAT);
runSyncAndSummaries().catch(logFailure('Initial sync/compute'));

// Approval reminders and 48h escalations don't need to wait for the hourly
// sync (and must still fire if BioStar is unreachable).
cron.schedule('*/15 * * * *', () => { runApprovalJobs().catch(logFailure('Approval jobs')); }, EAT);

// Live sync for the Live page: today's badges every LIVE_SYNC_MINUTES
// (default 2; 0 turns it off). Skips a tick if another sync is running.
const LIVE_SYNC_MINUTES = process.env.LIVE_SYNC_MINUTES === undefined ? 2 : parseInt(process.env.LIVE_SYNC_MINUTES, 10);
if (LIVE_SYNC_MINUTES > 0) {
  cron.schedule(`*/${LIVE_SYNC_MINUTES} * * * *`, () => { runLiveSync().catch(logFailure('Live sync')); }, EAT);
}

// Pattern profiling once a day, after the night shift's punches are in.
cron.schedule('30 3 * * *', () => { runProfiling().catch(logFailure('Pattern profiling')); }, EAT);

// The Director's weekly attendance digest, Monday 07:00 — after Sunday's
// night shift has ended and been synced.
cron.schedule('0 7 * * 1', () => { runWeeklyDigest().catch(logFailure('Weekly digest')); }, EAT);
