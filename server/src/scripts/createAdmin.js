import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { findOne, getDbMode, update, upsert } from '../data/store.js';
import { promptHidden } from './prompt.js';

// Usage: npm run create-admin -- admin@yourdomain.com "Your Name" [--promote]
const [email = process.env.ADMIN_EMAIL, name = 'Jobify Admin'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const promote = process.argv.includes('--promote');

async function main() {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error('Pass the admin email address as the first argument.');
  const existing = await findOne('users', 'email', cleanEmail);
  if (getDbMode() !== 'postgres' && !process.argv.includes('--allow-local')) {
    throw new Error('DATABASE_URL is not connected. Set it to your Neon connection string first.');
  }
  if (existing && existing.role !== 'admin' && !promote) {
    throw new Error('That email already has an account. Re-run with --promote to make it an admin.');
  }
  const [password, repeated] = await promptHidden(['New admin password (min 12 characters): ', 'Repeat password: ']);
  if (password.length < 12 || Buffer.byteLength(password) > 72) throw new Error('Password must be 12+ characters and at most 72 bytes.');
  if (password !== repeated) throw new Error('Passwords do not match.');
  const passwordHash = await bcrypt.hash(password, 12);

  if (existing) {
    await update('users', existing.id, { role: 'admin', passwordHash, isBlocked: false, sessionVersion: randomUUID() });
    console.log('Existing account is now an admin. Its old sessions were signed out.');
    return;
  }
  const id = `user-${randomUUID()}`;
  await upsert('users', id, {
    id,
    name,
    title: 'Platform Super Admin',
    email: cleanEmail,
    phone: '',
    passwordHash,
    role: 'admin',
    emailVerified: false,
    phoneVerified: false,
    isBlocked: false,
    subscriptionTier: 'free',
    creditsBalance: 0,
    appliedJobIds: [],
    savedJobIds: [],
    registeredOpportunityIds: [],
    verifiedBadges: [],
    createdAt: new Date().toISOString()
  });
  console.log('Admin account created. Sign in with this email and password.');
}

main().then(() => process.exit(0)).catch(err => {
  console.error(`[create-admin] ${err.message}`);
  process.exit(1);
});
