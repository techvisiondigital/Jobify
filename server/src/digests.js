import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { list, getById, update } from './data/store.js';
import { searchJobs } from './services/searchService.js';
import { getGatewayStatus, sendJobAlertDigest } from './services/notificationService.js';

// Invoke hourly from ONE scheduled process. Store acceptance by channel so a partial
// provider failure does not cause the other channel to be sent again on the next run.
export async function runDueDigests(now = Date.now()) {
  const gateways = await getGatewayStatus(false);
  const totals = { activeAlerts: 0, accepted: 0, unavailable: 0 };
  for (const alert of await list('job_alerts')) {
    if (!alert.isActive) continue;
    totals.activeAlerts++;
    const user = await getById('users', alert.userId);
    if (!user || user.isBlocked) continue;
    const interval = (alert.frequency === 'weekly' ? 7 : 1) * 86400000;
    const sent = { ...alert.lastDeliveredByChannel };
    for (const channel of ['email', 'sms']) {
      if (!alert.channels?.[channel]) continue;
      const last = Date.parse(sent[channel] || alert.createdAt) || 0;
      if (now - last < interval) continue;
      const verified = channel === 'email' ? user.emailVerified : user.phoneVerified;
      if (!verified || !gateways[channel].configured) {
        totals.unavailable++;
        continue;
      }
      const result = await searchJobs({ q: alert.query, location: alert.location, salaryMin: alert.salaryMin,
        radiusKm: alert.radiusKm, workplaceType: alert.workplaceType, limit: 100 });
      const jobs = result.jobs.filter(job => Date.parse(job.createdAt || '') > last);
      const digest = await sendJobAlertDigest({ user, alert: { ...alert, channels: { [channel]: true } }, matchedJobs: jobs });
      if (digest.dispatches.some(d => d.status === 'sent')) {
        sent[channel] = new Date(now).toISOString();
        await update('job_alerts', alert.id, { lastDeliveredByChannel: sent, lastSentAt: sent[channel], lastMatchCount: jobs.length });
        totals.accepted++;
      } else totals.unavailable++;
    }
  }
  return totals;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runDueDigests().then(result => console.log(JSON.stringify(result))).catch(() => {
    console.error('Scheduled digest run failed; inspect provider and database configuration.');
    process.exitCode = 1;
  });
}
