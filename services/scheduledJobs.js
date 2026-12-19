// The portal's background jobs, in one place so both ways of running the
// portal can call them:
//   - server.js (Windows Server): node-cron runs them in the always-on process.
//   - Vercel: Vercel Schedules call routes/cron.js, which runs them per request.
const { syncAttendance } = require('../sync/attendanceSync');
const { runApprovalJobs } = require('../sync/approvalJobs');
const { runProfiling } = require('../sync/profilingJob');
const { recomputeLookback } = require('./recompute');
const { runWeeklyDigest } = require('../sync/weeklyDigest');
const { runLiveSync, withSyncLock, markFullSync, markFullSyncFailed } = require('./liveSync');

// Summaries are rebuilt from scratch over the same lookback window the punch
// sync just covered (approved rows stay locked — see computeDailySummaries).
// Runs under the shared sync lock so it never overlaps a live sync.
async function runSyncAndSummaries() {
  await withSyncLock(async () => {
    try {
      await syncAttendance();
      await recomputeLookback();
      markFullSync();
    } catch (err) {
      markFullSyncFailed(err);
      throw err;
    }
  });
  await runApprovalJobs();
}

module.exports = { runSyncAndSummaries, runApprovalJobs, runLiveSync, runProfiling, runWeeklyDigest };
