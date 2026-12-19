// Scheduled jobs over HTTP, for hosts with no always-on process (Vercel).
// Vercel Schedules call GET /api/cron/<job> with "Authorization: Bearer
// <CRON_SECRET>". Without CRON_SECRET set, every request is refused, so on
// Windows Server (where node-cron runs the jobs) these routes do nothing.
const crypto = require('crypto');
const express = require('express');
const jobs = require('../services/scheduledJobs');

const router = express.Router();

const JOBS = {
  // Hourly: full BioStar sync + summaries + approval jobs.
  sync: jobs.runSyncAndSummaries,
  // Every 15 minutes: today's badges for the Live page, then approval
  // reminders/escalations (which must run even if BioStar is unreachable).
  frequent: async () => {
    let live;
    try {
      live = await jobs.runLiveSync();
    } catch (err) {
      live = { error: err.message };
    }
    await jobs.runApprovalJobs();
    return { live };
  },
  profiling: jobs.runProfiling,
  digest: jobs.runWeeklyDigest
};

function authorized(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(req.headers.authorization || '');
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

router.get('/cron/:job', async (req, res) => {
  if (!authorized(req)) return res.status(401).json({ error: 'Unauthorized' });
  const job = JOBS[req.params.job];
  if (!job) return res.status(404).json({ error: 'Unknown job' });
  try {
    const result = await job();
    res.json({ ok: true, result: result ?? null });
  } catch (err) {
    console.error(`Cron job ${req.params.job} failed:`, err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
