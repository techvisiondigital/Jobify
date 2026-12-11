import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const server = path.join(repo, 'server');
const safeEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  ['SYSTEMROOT', 'WINDIR', 'PATH', 'TEMP', 'TMP', 'COMSPEC', 'PATHEXT'].includes(key.toUpperCase())));

test('production startup lists missing settings by name only', () => {
  const result = spawnSync(process.execPath, ['src/index.js'], {
    cwd: server, encoding: 'utf8', timeout: 20000,
    env: { ...safeEnv, NODE_ENV: 'production', JWT_SECRET: 'k'.repeat(16) + 'Qx7pL2vN9rT4wY8z' + 'm'.repeat(16),
      R2_BUCKET: 'same-bucket', R2_PUBLIC_BUCKET: 'same-bucket', DOTENV_CONFIG_PATH: path.join(server, 'absent.env') }
  });
  assert.notEqual(result.status, 0);
  for (const name of ['DATABASE_URL', 'CLIENT_URL', 'R2_ACCESS_KEY_ID', 'R2_PUBLIC_URL', 'R2_ACCOUNT_ID', 'must differ']) {
    assert.match(result.stderr, new RegExp(name));
  }
});

test('Resend, Twilio templates and phone formats', async t => {
  const dir = await mkdtemp(path.join(repo, '.jobify-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  Object.assign(process.env, {
    NODE_ENV: 'test', LOCAL_DB_PATH: path.join(dir, 'db.json'),
    RESEND_API_KEY: 're_test_placeholder', EMAIL_FROM: 'Jobify <no-reply@example.invalid>'
  });
  const notify = await import('../src/services/notificationService.js');

  assert.equal(notify.normalizePhone('98765 43210'), '+919876543210');
  assert.equal(notify.normalizePhone('+91 98765-43210'), '+919876543210');
  assert.equal(notify.normalizePhone('09876543210'), '+919876543210');
  assert.equal(notify.normalizePhone('+1 (415) 555-0100'), '+14155550100');
  for (const text of Object.values(notify.SMS_TEMPLATES)) {
    assert.ok(text.includes('{#var#}') && text.length <= 160);
  }

  const calls = [];
  const realFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = realFetch; });
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response('{"id":"email_test"}', { status: calls.length === 1 ? 200 : 429 });
  };
  const sent = await notify.sendEmail({ to: 'person@example.invalid', subject: 'Hello', text: '<b>plain</b>', idempotencyKey: 'otp-1' });
  assert.equal(sent.status, 'sent');
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer re_test_placeholder');
  assert.equal(calls[0].init.headers['Idempotency-Key'], 'otp-1');
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body, { from: 'Jobify <no-reply@example.invalid>', to: ['person@example.invalid'], subject: 'Hello', text: '<b>plain</b>' });
  assert.equal((await notify.sendEmail({ to: 'person@example.invalid', subject: 'Again', text: 'x' })).status, 'failed');

  // Twilio is not configured here: SMS is recorded but never reported as sent.
  const sms = await notify.sendSms({ to: '9876543210', message: 'test' });
  assert.equal(sms.status, 'logged_dev');
  await assert.rejects(notify.sendOtp({ identifier: '+919876543210', channel: 'sms' }), /not configured/);
});
