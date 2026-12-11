import crypto from 'crypto';
import twilio from 'twilio';
import { signingKey } from '../config/security.js';
import { list, getById, upsert, update, query } from '../data/store.js';

const env = name => (process.env[name] || '').trim();

/**
 * India requires every SMS to match a DLT-registered template exactly.
 * Register these texts (with {#var#} placeholders) on your DLT portal and with Twilio.
 * Each variable is limited to 30 characters.
 */
export const SMS_TEMPLATES = {
  otp: 'Your Jobify verification code is {#var#}. It is valid for 10 minutes. Do not share it with anyone.',
  job_alert: 'Jobify: {#var#} new jobs match your saved alert. Log in to Jobify to view them.',
  stage_update: 'Jobify: your application status is now {#var#}. Log in to Jobify for details.',
  interview: 'Jobify: your interview is scheduled on {#var#} at {#var#}. Log in to Jobify to join.'
};

function fillTemplate(name, ...values) {
  let i = 0;
  return SMS_TEMPLATES[name].replace(/\{#var#\}/g, () => String(values[i++] ?? '').replace(/\s+/g, ' ').slice(0, 30));
}

/** Converts user-entered numbers to E.164. Ten-digit Indian mobiles get +91. */
export function normalizePhone(value) {
  const digits = String(value || '').replace(/[\s().-]/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`;
  return digits;
}

function getEmailProviderConfig() {
  return {
    provider: 'resend',
    configured: Boolean(env('RESEND_API_KEY') && env('EMAIL_FROM')),
    from: env('EMAIL_FROM')
  };
}

function getSmsProviderConfig() {
  const hasAccount = /^AC[0-9a-f]{32}$/i.test(env('TWILIO_ACCOUNT_SID'));
  const hasAuth = Boolean((env('TWILIO_API_KEY_SID') && env('TWILIO_API_KEY_SECRET')) || env('TWILIO_AUTH_TOKEN'));
  const hasSender = Boolean(env('TWILIO_MESSAGING_SERVICE_SID') || env('TWILIO_FROM'));
  return { provider: 'twilio', configured: hasAccount && hasAuth && hasSender };
}

let twilioClient = null;
function getTwilioClient() {
  if (!twilioClient) {
    const accountSid = env('TWILIO_ACCOUNT_SID');
    // Prefer a revocable API key over the account's master auth token.
    twilioClient = env('TWILIO_API_KEY_SID') && env('TWILIO_API_KEY_SECRET')
      ? twilio(env('TWILIO_API_KEY_SID'), env('TWILIO_API_KEY_SECRET'), { accountSid })
      : twilio(accountSid, env('TWILIO_AUTH_TOKEN'));
  }
  return twilioClient;
}

function hashOtp(identifier, purpose, code) {
  return crypto
    .createHmac('sha256', signingKey)
    .update(`${String(identifier).toLowerCase()}:${purpose}:${String(code).trim()}`)
    .digest('hex');
}

async function logOutbox({ channel, provider, recipient, subject = '', body = '', templateType = 'generic', status, meta = {} }) {
  const entry = {
    id: `notif-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    channel,
    provider,
    recipient,
    subject: templateType.startsWith('otp_') ? 'Verification code' : subject,
    body: templateType.startsWith('otp_') ? '[redacted]' : body,
    templateType,
    status,
    meta,
    createdAt: new Date().toISOString()
  };
  await upsert('notification_outbox', entry.id, entry);
  return entry;
}

export async function getGatewayStatus(includeCount = true) {
  const emailCfg = getEmailProviderConfig();
  const smsCfg = getSmsProviderConfig();
  const outbox = includeCount ? await list('notification_outbox') : [];
  return {
    email: { provider: emailCfg.provider, configured: emailCfg.configured, from: emailCfg.from },
    sms: { provider: smsCfg.provider, configured: smsCfg.configured },
    outboxCount: outbox.length
  };
}

export async function sendEmail({ to, subject, text, templateType = 'transactional', meta = {}, idempotencyKey }) {
  const cfg = getEmailProviderConfig();
  if (!to) throw new Error('Recipient email is required.');

  let status = 'logged_dev';
  let errorMsg = null;
  if (cfg.configured) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env('RESEND_API_KEY')}`,
          'Content-Type': 'application/json',
          'User-Agent': 'jobify-backend/1.0',
          ...(idempotencyKey ? { 'Idempotency-Key': String(idempotencyKey).slice(0, 256) } : {})
        },
        // Plain text only: user-supplied text is never interpolated into HTML.
        body: JSON.stringify({ from: cfg.from, to: [to], subject, text: text || subject }),
        signal: AbortSignal.timeout(10000)
      });
      status = response.ok ? 'sent' : 'failed';
      if (!response.ok) errorMsg = `Resend HTTP ${response.status}`;
    } catch (err) {
      status = 'failed';
      errorMsg = err?.name === 'TimeoutError' ? 'Resend timeout' : 'Resend request failed';
    }
  }

  const outboxEntry = await logOutbox({
    channel: 'email',
    provider: cfg.configured ? 'resend' : 'resend-dev-outbox',
    recipient: to,
    subject,
    body: text || '',
    templateType,
    status,
    meta: { ...meta, ...(errorMsg ? { error: errorMsg } : {}) }
  });
  return { ok: status !== 'failed', status, provider: outboxEntry.provider, outboxId: outboxEntry.id };
}

export async function sendSms({ to, message, templateType = 'transactional', meta = {} }) {
  const cfg = getSmsProviderConfig();
  const recipient = normalizePhone(to);
  if (!/^\+[1-9]\d{7,14}$/.test(recipient)) throw new Error('A valid mobile number is required.');

  let status = 'logged_dev';
  let errorMsg = null;
  if (cfg.configured) {
    try {
      await getTwilioClient().messages.create({
        to: recipient,
        body: message,
        ...(env('TWILIO_MESSAGING_SERVICE_SID')
          ? { messagingServiceSid: env('TWILIO_MESSAGING_SERVICE_SID') }
          : { from: env('TWILIO_FROM') })
      });
      status = 'sent';
    } catch (err) {
      status = 'failed';
      errorMsg = err?.code ? `Twilio error ${err.code}` : 'Twilio request failed';
    }
  }

  const outboxEntry = await logOutbox({
    channel: 'sms',
    provider: cfg.configured ? 'twilio' : 'twilio-dev-outbox',
    recipient,
    body: message,
    templateType,
    status,
    meta: { ...meta, ...(errorMsg ? { error: errorMsg } : {}) }
  });
  return { ok: status !== 'failed', status, provider: outboxEntry.provider, outboxId: outboxEntry.id };
}

function normalizeOtpIdentifier(identifier, channel) {
  const trimmed = String(identifier || '').trim();
  if (channel === 'sms') {
    return normalizePhone(trimmed);
  }
  return trimmed.toLowerCase();
}

export async function sendOtp({ identifier, channel = 'email', purpose = 'verify' }) {
  const cleanId = normalizeOtpIdentifier(identifier, channel);
  if (cleanId.length > 254 || !(channel === 'sms' ? /^\+[1-9]\d{7,14}$/ : /^[^\s@]+@[^\s@]+\.[^\s@]+$/).test(cleanId)) throw Object.assign(new Error('Enter a valid email address or mobile number.'), { status: 400 });
  if (!(channel === 'sms' ? getSmsProviderConfig() : getEmailProviderConfig()).configured) {
    throw Object.assign(new Error('Verification delivery is not configured.'), { status: 503 });
  }

  const tenMinutesAgo = Date.now() - 10 * 60 * 1000;
  const recentOtps = await query(
    'otp_verifications',
    r =>
      r.identifier === cleanId &&
      r.purpose === purpose &&
      new Date(r.createdAt || 0).getTime() >= tenMinutesAgo
  );
  if (recentOtps.length >= 5) {
    throw Object.assign(new Error('Too many OTP requests. Please wait a few minutes before retrying.'), {
      status: 429
    });
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const ttlMinutes = 10;
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();
  const record = {
    id: `otp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    identifier: cleanId,
    channel,
    purpose,
    codeHash: hashOtp(cleanId, purpose, code),
    verified: false,
    attempts: 0,
    expiresAt,
    createdAt: new Date().toISOString()
  };

  // Activate only after the delivery provider accepted the message.

  const dispatch =
    channel === 'sms'
      ? await sendSms({ to: cleanId, message: fillTemplate('otp', code), templateType: `otp_${purpose}` })
      : await sendEmail({
          to: cleanId,
          subject: 'Your Jobify verification code',
          text: `Your Jobify verification code is ${code}. It is valid for ${ttlMinutes} minutes. Do not share it with anyone.`,
          templateType: `otp_${purpose}`,
          idempotencyKey: record.id
        });

  if (dispatch.status !== 'sent') throw Object.assign(new Error('Verification delivery unavailable.'), { status: 503 });
  await upsert('otp_verifications', record.id, record);
  return {
    ok: true,
    channel,
    purpose,
    expiresAt,
    provider: dispatch.provider,
    status: dispatch.status
  };
}

const inFlight = new Set();
export async function verifyOtp(input) {
  const channel = input.channel || (String(input.identifier).includes('@') ? 'email' : 'sms');
  const key = JSON.stringify([channel, normalizeOtpIdentifier(input.identifier, channel), input.purpose]);
  if (inFlight.has(key)) return { valid: false, error: 'Verification in progress.' };
  inFlight.add(key);
  try { return await consumeOtp(input); } finally { inFlight.delete(key); }
}

async function consumeOtp({ identifier, code, purpose = 'verify', channel }) {
  const resolvedChannel = channel || (String(identifier || '').includes('@') ? 'email' : 'sms');
  const cleanId = normalizeOtpIdentifier(identifier, resolvedChannel);
  const cleanCode = String(code || '').trim();
  if (!cleanId || !cleanCode) {
    return { valid: false, error: 'Identifier and verification code are required.' };
  }

  const records = await query(
    'otp_verifications',
    r => r.identifier === cleanId && r.channel === resolvedChannel && r.purpose === purpose
  );
  records.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const latest = records[0];
  if (!latest || latest.verified) {
    return { valid: false, error: 'No active OTP found. Please request a new code.' };
  }
  if (new Date(latest.expiresAt) < new Date()) {
    return { valid: false, error: 'OTP has expired. Please request a new code.' };
  }
  if ((latest.attempts || 0) >= 5) {
    return { valid: false, error: 'Maximum OTP attempts exceeded. Request a new code.' };
  }

  const candidateHash = hashOtp(cleanId, purpose, cleanCode);
  const matches = crypto.timingSafeEqual(
    Buffer.from(candidateHash, 'hex'),
    Buffer.from(latest.codeHash, 'hex')
  );

  if (!matches) {
    await update('otp_verifications', latest.id, { attempts: (latest.attempts || 0) + 1 });
    return { valid: false, error: 'Incorrect verification code.' };
  }

  await update('otp_verifications', latest.id, {
    verified: true,
    verifiedAt: new Date().toISOString()
  });

  return { valid: true, identifier: cleanId, channel: latest.channel, purpose };
}

export async function sendJobAlertDigest({ user, alert, matchedJobs = [] }) {
  if (!user) return { ok: false, skipped: true };
  const channels = alert?.channels || { email: true, sms: false };
  const count = matchedJobs.length;
  const topLines = matchedJobs
    .slice(0, 5)
    .map(j => `• ${j.title} at ${j.company} (${j.location}) — ${j.salary}`)
    .join('\n');

  const results = [];
  if (channels.email && user.email) {
    results.push(
      await sendEmail({
        to: user.email,
        subject: `[Jobify ${alert.frequency || 'daily'} Alert] ${count} matching jobs for "${alert.name}"`,
        text: count > 0
          ? `Hi ${user.name},\n\nHere are ${count} Jobify jobs matching "${alert.name}":\n\n${topLines}`
          : `Hi ${user.name}, no new openings matched "${alert.name}" today.`,
        templateType: 'job_alert_digest',
        meta: { alertId: alert.id, matchCount: count }
      })
    );
  }
  if (channels.sms && user.phone && user.phoneVerified) {
    results.push(
      await sendSms({
        to: user.phone,
        message: fillTemplate('job_alert', count),
        templateType: 'job_alert_digest',
        meta: { alertId: alert.id, matchCount: count }
      })
    );
  }
  return { ok: true, dispatches: results, matchCount: count };
}

async function verifiedPhoneFor(userId) {
  const user = userId ? await getById('users', userId) : null;
  return user && !user.isBlocked && user.phoneVerified ? user.phone : null;
}

export async function sendStageUpdateNotification({ candidate, job, previousStage, newStage, feedback = '' }) {
  const email = candidate?.email;
  const phone = await verifiedPhoneFor(candidate?.userId);
  const roleTitle = job?.title || candidate?.appliedFor || 'your application';
  const company = job?.company || 'the hiring team';
  const msg = `Hi ${candidate?.name || 'Candidate'}, your Jobify application for ${roleTitle} at ${company} moved from ${previousStage || 'Applied'} to ${newStage}.${feedback ? ` Note: ${feedback}` : ''}`;

  const dispatches = [];
  if (email) {
    dispatches.push(
      await sendEmail({
        to: email,
        subject: `Jobify Application Update: ${newStage} - ${roleTitle}`,
        text: msg,
        templateType: 'ats_stage_update',
        meta: { candidateId: candidate?.id, newStage }
      })
    );
  }
  if (phone) {
    dispatches.push(
      await sendSms({
        to: phone,
        message: fillTemplate('stage_update', newStage),
        templateType: 'ats_stage_update',
        meta: { candidateId: candidate?.id, newStage }
      })
    );
  }
  return { ok: true, dispatches };
}

export async function sendInterviewNotification({ interview, candidateEmail, recruiterEmail }) {
  const appUrl = env('CLIENT_URL').split(',')[0].trim().replace(/\/$/, '');
  const roomLink = `${appUrl}/interviews/${interview.roomId}`;
  const msg = `Jobify Interview Scheduled: ${interview.role} with ${interview.candidateName} on ${interview.date} at ${interview.time} (${interview.mode || 'webrtc'}). Sign in and join: ${roomLink}`;

  const dispatches = [];
  if (candidateEmail) {
    dispatches.push(
      await sendEmail({
        to: candidateEmail,
        subject: `Jobify Interview Confirmed: ${interview.role} (${interview.date})`,
        text: msg,
        templateType: 'interview_scheduled',
        meta: { interviewId: interview.id, roomId: interview.roomId }
      })
    );
  }
  if (recruiterEmail && recruiterEmail !== candidateEmail) {
    dispatches.push(
      await sendEmail({
        to: recruiterEmail,
        subject: `Jobify Interview Host Link: ${interview.candidateName} (${interview.date})`,
        text: msg,
        templateType: 'interview_scheduled',
        meta: { interviewId: interview.id, roomId: interview.roomId }
      })
    );
  }
  const phone = await verifiedPhoneFor(interview.candidateUserId);
  if (phone) {
    dispatches.push(
      await sendSms({
        to: phone,
        message: fillTemplate('interview', interview.date, interview.time),
        templateType: 'interview_scheduled',
        meta: { interviewId: interview.id }
      })
    );
  }
  return { ok: true, dispatches };
}
