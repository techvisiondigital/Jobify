import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import crypto from 'node:crypto';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const entry = path.join(repo, 'server/src/index.js');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const safeEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  ['SYSTEMROOT','WINDIR','PATH','TEMP','TMP','COMSPEC','PATHEXT'].includes(key.toUpperCase())));

test('production refuses a missing signing key', () => {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e',
    "import './src/config/security.js'"], { cwd: path.join(repo, 'server'), env: { ...safeEnv, NODE_ENV: 'production' }, encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /high-entropy JWT_SECRET/);
});

test('three-portal integration on an isolated local database', { timeout: 90000 }, async t => {
  const dir = await mkdtemp(path.join(repo, '.jobify-test-'));
  const listener = createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const base = `http://127.0.0.1:${port}`;
  const cronSecret = crypto.randomBytes(32).toString('hex');
  const child = spawn(process.execPath, [entry], { cwd: dir, stdio: 'ignore', windowsHide: true,
    env: { ...safeEnv, PORT: String(port), NODE_ENV: 'test', ALLOW_DEMO_AUTH: 'true',
      LOCAL_DB_PATH: path.join(dir, 'fixture.json'), LOCAL_UPLOAD_DIR: path.join(dir, 'uploads'),
      DOTENV_CONFIG_PATH: path.join(dir, 'absent'), CRON_SECRET: cronSecret,
      CLIENT_IP_HEADER: 'cf-connecting-ip' } });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'exit');
      child.kill();
      await stopped;
    }
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  for (let n = 0; n < 120; n++) {
    if (await fetch(`${base}/api/health`).then(r => r.ok).catch(() => false)) break;
    assert.equal(child.exitCode, null, 'fixture server exited at startup');
    await sleep(150);
  }
  let checks = 0;
  async function api(endpoint, token, method = 'GET', payload, status = 200) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const form = payload instanceof FormData;
    if (payload && !form) headers['Content-Type'] = 'application/json';
    const r = await fetch(`${base}/api${endpoint}`, { method, headers, body: form ? payload : JSON.stringify(payload) });
    assert.equal(r.status, status, `${method} ${endpoint}`);
    checks++;
    if (r.status === 204) return null;
    return r.headers.get('Content-Type')?.includes('application/json') ? r.json() : r.arrayBuffer();
  }
  const pass = crypto.randomBytes(20).toString('hex');
  async function register(name, role) {
    return api('/auth/register', null, 'POST', { name, role, email: `${name}@example.invalid`, password: pass, companyName: 'Fixture Employer' }, 201);
  }
  const { token: admin } = await api('/auth/demo', null, 'POST', { role: 'admin' });
  const { token: candidate, user } = await register('Seeker', 'candidate');
  const { token: recruiter, user: owner } = await register('Employer', 'recruiter');
  const { token: other } = await register('SecondEmployer', 'recruiter');
  assert.equal((await api('/auth/login', null, 'POST', { email: user.email, password: pass })).user.id, user.id);
  await api('/admin/users', candidate, 'GET', undefined, 403);
  await api('/recruiter/candidates', null, 'GET', undefined, 401);
  await api('/auth/firebase', null, 'POST', {}, 503);
  await api('/auth/otp/send', candidate, 'POST', { email: user.email, purpose: 'verify' }, 503);
  const forgot = await api('/auth/forgot-password', null, 'POST', { email: user.email });
  assert.deepEqual(Object.keys(forgot).sort(), ['message','ok']);
  const brand = (await api('/recruiter/company', recruiter, 'PUT', { culture: 'Collaborative design', benefits: ['Health'] })).company;
  assert.equal(brand.culture, 'Collaborative design');
  await api('/recruiter/candidates/search?q=design', recruiter, 'GET', undefined, 403);
  const pending = (await api('/recruiter/jobs', recruiter, 'POST', { title: 'Design Engineer', description: 'Fixture job', mandatorySkills: ['Design'] }, 201)).pendingJob;
  const job = (await api(`/admin/jobs/${pending.id}/approve`, admin, 'POST')).approvedJob;
  await api(`/admin/companies/${owner.companyId}/verify`, admin, 'POST', { verified: true });
  assert.equal((await api(`/companies/${brand.slug}`)).company.isVerified, true);
  assert.equal((await api(`/jobs/${job.id}`)).job.title, 'Design Engineer');
  assert.ok((await api('/jobs?q=Design')).jobs.some(j => j.id === job.id));
  await api('/jobs/recommended', candidate);
  await api(`/jobs/${job.id}/save`, candidate, 'POST');
  await api('/candidate/profile', candidate, 'PUT', { title: 'Design lead', searchable: false });
  await api('/candidate/resume-builder', candidate, 'PUT', { searchable: false, education: [{ degree: 'B.Tech' }] });
  assert.equal((await api('/candidate/profile', candidate)).profile.searchable, false);
  // Minimal synthetic documents and images, not records from the user's database.
  const document = new FormData();
  const docx = Buffer.from('UEsDBBQAAAAIAKBciF10JJxTuwAAAD4BAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbJWQuQ7CMAyGX6XKiqgRAwNquwArMPACVuq2EbkUuxxvT8o1sDHa//FZrk73SFzcnPVcq0EkrgFYD+SQyxDJZ6ULyaHkMfUQUZ+xJ1guFivQwQt5mcvUoZpqSx2OVordLa/ZBF+rRJZVsXkZJ1atMEZrNErW4eLbH8r8TShz8unhwUSeZYOCpjpcKCXTUnHEJHt0uQ6uIbXQBj26jCgn41+80HVG0zc/tcUUNDEb3ztbfhWHxn/ugOfbmgdQSwMEFAAAAAgAoFyIXWF7L0OJAAAA8gAAAAsAAABfcmVscy8ucmVsc43POw4CIRAG4KsQDrCzWlgYoLLZ1ngBAsMjLo8MGPX2UlisxsJy5p98f0accdU9ltxCrI090pqb5KH3egRoJmDSbSoV80hcoaT7GMlD1eaqPcJ+ng9AW4MrsTXZYiWnxe44uzwr/mMX56LBUzG3hLn/qPi6GLImj13yeyEL9r2eBstBCfh4Ub0AUEsDBBQAAAAIAKBciF0EgMbGkgAAAMIAAAARAAAAd29yZC9kb2N1bWVudC54bWxFzjsOwjAMBuCrRD1AXTEwRKEjAyM9gUlCG5GXHJeU29OUgeWz/Fu2rKo0Sa/BRhZb8LHIeukW5iwBil5swNKnbOM+eyYKyHtLM9REJlPSthQX5+DhNAxnCOhiN6oqH8l8Ws0NavB4dRuvZIXGaJxBtr2YXs77IsXdomax5+KGb5w0ucy9grbVpMN8+LsM/6/HL1BLAQIUABQAAAAIAKBciF10JJxTuwAAAD4BAAATAAAAAAAAAAAAAACAAQAAAABbQ29udGVudF9UeXBlc10ueG1sUEsBAhQAFAAAAAgAoFyIXWF7L0OJAAAA8gAAAAsAAAAAAAAAAAAAAIAB7AAAAF9yZWxzLy5yZWxzUEsBAhQAFAAAAAgAoFyIXQSAxsaSAAAAwgAAABEAAAAAAAAAAAAAAIABngEAAHdvcmQvZG9jdW1lbnQueG1sUEsFBgAAAAADAAMAuQAAAF8CAAAAAA==', 'base64');
  document.append('resume', new Blob([docx], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'fixture.docx');
  const wordUpload = await api('/resume/upload', candidate, 'POST', document);
  assert.ok(wordUpload.resumeDetails.skills.includes('React'));
  const picture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGNkYPjPwMDAxAAGAAsfAQMU4wsAAAAAAElFTkSuQmCC', 'base64');
  const photo = new FormData();
  photo.append('photo', new Blob([picture], { type: 'image/png' }), 'profile.png');
  await api('/resume/photo', candidate, 'POST', photo);
  const logo = new FormData();
  logo.append('logo', new Blob([picture], { type: 'image/png' }), 'logo.png');
  await api('/recruiter/company/media', recruiter, 'POST', logo);
  const resume = new FormData();
  const pdf = await readFile(path.join(repo, 'Job_Portal_Requirements.pdf'));
  resume.append('resume', new Blob([pdf], { type: 'application/pdf' }), 'fixture.pdf');
  const uploaded = await api('/resume/upload', candidate, 'POST', resume);
  const endpoint = uploaded.resumeUrl.replace(/^\/api/, '');
  assert.ok(endpoint.startsWith('/assets/'));
  assert.deepEqual(Buffer.from(await api(endpoint, candidate)), pdf);
  await api(endpoint, other, 'GET', undefined, 404);
  const response = await api(`/jobs/${job.id}/apply`, candidate, 'POST', { screeningAnswers: [] }, 201);
  const row = response.candidate;
  assert.ok((await api('/recruiter/candidates', recruiter)).candidates.some(c => c.id === row.id));
  assert.equal((await api('/recruiter/candidates', other)).candidates.length, 0);
  assert.deepEqual(Buffer.from(await api(endpoint, recruiter)), pdf);
  await api(`/recruiter/candidates/${row.id}/notes`, recruiter, 'POST', { note: 'Fixture note' }, 201);
  await api(`/recruiter/candidates/${row.id}/stage`, recruiter, 'PATCH', { stage: 'Screening' });
  await api(`/recruiter/candidates/${row.id}/stage`, other, 'PATCH', { stage: 'Screening' }, 404);
  assert.equal((await api('/candidate/applications', candidate)).applications.find(a => a.jobId === job.id).stage, 'Screening');
  await api('/recruiter/candidates/search?q=Design', recruiter);
  assert.ok(!(await api(`/recruiter/jobs/${job.id}/recommended-candidates`, recruiter)).candidates.some(c => c.userId === user.id));
  const room = (await api('/recruiter/interviews', recruiter, 'POST', { candidateId: row.id, candidateName: user.name,
    jobId: job.id, role: 'Design', date: '2030-01-10', time: '10:00' }, 201)).interview;
  assert.ok((await api('/candidate/interviews', candidate)).interviews.some(i => i.id === room.id));
  await api(`/interviews/${room.roomId}`, candidate);
  await api(`/interviews/${room.roomId}`, other, 'GET', undefined, 404);
  await api(`/interviews/${room.roomId}/signal`, recruiter, 'POST', { type: 'join', senderId: 'host' }, 201);
  assert.equal((await api(`/interviews/${room.roomId}/signals`, candidate)).signals.length, 1);
  // Storage/ACL fixture only; this is not evidence of playable two-device video.
  const clip = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x80]);
  const formClip = new FormData();
  formClip.append('recording', new Blob([clip], { type: 'video/webm' }), 'access-check.webm');
  const saved = await api(`/interviews/${room.roomId}/recording`, recruiter, 'POST', formClip, 201);
  const clipEndpoint = saved.recordingUrl.replace(/^\/api/, '');
  assert.deepEqual(Buffer.from(await api(clipEndpoint, candidate)), clip);
  await api(clipEndpoint, other, 'GET', undefined, 404);
  const alert = (await api('/candidate/alerts', candidate, 'POST', { name: 'Design', query: 'Design' }, 201)).alert;
  await api(`/candidate/alerts/${alert.id}`, candidate, 'PATCH', { frequency: 'weekly' });
  assert.ok((await api('/candidate/alerts', candidate)).alerts.some(a => a.frequency === 'weekly'));
  const digest = await api(`/candidate/alerts/${alert.id}/digest`, candidate, 'POST');
  assert.equal(digest.deliveryConfirmed, false);
  assert.equal(digest.sentAt, null);
  await api(`/candidate/alerts/${alert.id}`, candidate, 'DELETE');
  const quiz = (await api('/assessments', candidate)).assessments[0];
  const attempt = await api(`/assessments/${quiz.id}/start`, candidate, 'POST', {}, 201);
  assert.ok(attempt.questions.every(q => !('correctIndex' in q)));
  const grade = await api(`/assessments/attempts/${attempt.attemptId}/submit`, candidate, 'POST', { answers: [] });
  assert.equal(grade.passed, false);
  const opp = (await api('/opportunities')).opportunities[0];
  await api(`/opportunities/${opp.id}/register`, candidate, 'POST');
  const post = (await api('/feed', candidate, 'POST', { content: 'Fixture announcement' }, 201)).post;
  await api(`/feed/${post.id}/like`, candidate, 'POST');
  await api(`/feed/${post.id}/comments`, candidate, 'POST', { text: 'Thanks' }, 201);
  assert.ok((await api('/chat', candidate, 'POST', { message: 'Jobs' })).reply.text);
  const before = await api('/billing/overview', recruiter);
  for (const route of ['/billing/subscribe','/billing/credits','/billing/promo/early-partner','/candidate/subscription']) {
    await api(route, recruiter, 'POST', {}, 503);
  }
  assert.deepEqual(await api('/billing/overview', recruiter), before);
  await api('/billing/invoices', recruiter);
  const ticket = (await api('/contact', null, 'POST', { name: 'Fixture', email: user.email, message: 'Support' }, 201)).ticket;
  await api(`/admin/tickets/${ticket.id}`, admin, 'PATCH', { status: 'Resolved' });
  await api('/contact/newsletter', null, 'POST', { email: user.email }, 201);
  const report = (await api(`/jobs/${job.id}/flag`, candidate, 'POST', { reason: 'Review listing' }, 201)).report;
  await api(`/admin/moderation/${report.id}/resolve`, admin, 'POST', { action: 'dismiss' });
  for (const route of ['/admin/overview','/admin/users','/admin/tickets','/admin/moderation','/admin/notifications']) await api(route, admin);
  const worker = spawnSync(process.execPath, [path.join(repo, 'server/src/digests.js')], {
    cwd: dir, encoding: 'utf8', env: { ...safeEnv, NODE_ENV: 'test', LOCAL_DB_PATH: path.join(dir, 'fixture.json'), DOTENV_CONFIG_PATH: path.join(dir, 'absent') }
  });
  assert.equal(worker.status, 0);
  assert.equal(JSON.parse(worker.stdout).accepted, 0);
  assert.equal((await api('/health')).googleSignIn, false);
  assert.equal((await fetch(`${base}/api/internal/diagnostics`)).status, 404);
  const seen = async headers => (await fetch(`${base}/api/internal/diagnostics`, { headers: { Authorization: `Bearer ${cronSecret}`, ...headers } })).json();
  assert.equal((await seen({ 'CF-Connecting-IP': '203.0.113.7' })).rateLimitAddress, '203.0.113.7');
  assert.equal((await seen({ 'CF-Connecting-IP': 'not-an-address' })).fromPlatformHeader, false);
  assert.equal((await seen({ 'X-Forwarded-For': '198.51.100.9' })).fromPlatformHeader, false);
  assert.equal((await fetch(`${base}/api/internal/alerts/dispatch`, { method: 'POST' })).status, 404);
  assert.equal((await fetch(`${base}/api/internal/alerts/dispatch`, { method: 'POST', headers: { Authorization: 'Bearer wrong' } })).status, 404);
  const cron = await fetch(`${base}/api/internal/alerts/dispatch`, { method: 'POST', headers: { Authorization: `Bearer ${cronSecret}` } });
  assert.equal(cron.status, 200);
  assert.equal((await cron.json()).accepted, 0);
  await api('/admin/search/reindex', admin, 'POST');
  await api('/resume', candidate, 'DELETE');
  await api(endpoint, candidate, 'GET', undefined, 404);
  await api(`/admin/users/${user.id}/block`, admin, 'PATCH', { isBlocked: true });
  assert.equal((await api('/auth/me', candidate)).authenticated, false);
  await api(`/admin/users/${user.id}/block`, admin, 'PATCH', { isBlocked: false });
  await api('/auth/logout', recruiter, 'POST', undefined, 204);
  assert.equal((await api('/auth/me', recruiter)).authenticated, false);
  t.diagnostic(`${checks} HTTP status checks passed, plus response and persisted-state assertions.`);
});
