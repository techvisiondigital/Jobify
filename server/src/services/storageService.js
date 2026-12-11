import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { list, getById, findOne, upsert, remove } from '../data/store.js';
import { MVP_CAPACITY_BASELINE } from '../data/seedData.js';
import { userError } from '../utils/errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_UPLOAD_ROOT = path.resolve(__dirname, '../../uploads');

const CATEGORY_RULES = {
  resume: {
    folder: 'resumes',
    maxBytes: 5 * 1024 * 1024, // 5 MB cap (1.0 MB MVP target)
    targetMb: 1.0,
    extensions: ['.pdf', '.docx'],
    mimeTypes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
  },
  photo: {
    folder: 'photos',
    maxBytes: 1 * 1024 * 1024, // 1 MB cap (0.5 MB MVP target)
    targetMb: 0.5,
    extensions: ['.jpg', '.jpeg', '.png', '.webp'],
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp']
  },
  company_media: {
    folder: 'company_media',
    maxBytes: 2 * 1024 * 1024, // 2 MB cap (1.5 MB/company MVP target)
    targetMb: 1.5,
    extensions: ['.jpg', '.jpeg', '.png', '.webp'],
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp']
  },
  recording: {
    folder: 'recordings',
    maxBytes: 25 * 1024 * 1024, // 25 MB WebRTC interview clip cap
    targetMb: 10.0,
    extensions: ['.webm', '.mp4'],
    mimeTypes: ['video/webm', 'video/mp4']
  }
};

export function getLocalUploadRoot() {
  return process.env.LOCAL_UPLOAD_DIR?.trim()
    ? path.resolve(process.env.LOCAL_UPLOAD_DIR.trim())
    : DEFAULT_UPLOAD_ROOT;
}

const PUBLIC_CATEGORIES = new Set(['photo', 'company_media']);
const trimmed = name => (process.env[name] || '').trim();

function isR2Configured() {
  return Boolean(
    (trimmed('R2_ENDPOINT') || trimmed('R2_ACCOUNT_ID')) &&
      trimmed('R2_ACCESS_KEY_ID') &&
      trimmed('R2_SECRET_ACCESS_KEY') &&
      trimmed('R2_BUCKET')
  );
}

function isPublicR2Configured() {
  return Boolean(trimmed('R2_PUBLIC_BUCKET') && /^https:\/\//i.test(trimmed('R2_PUBLIC_URL')));
}

export function getActiveProvider() {
  const preferred = trimmed('STORAGE_PROVIDER').toLowerCase();
  if (preferred === 'local') return 'local';
  return isR2Configured() ? 'r2' : 'local';
}

// Names of missing settings only; values are never reported.
export function missingProductionStorageSettings() {
  const required = ['R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_BUCKET', 'R2_PUBLIC_URL'];
  const missing = required.filter(name => !trimmed(name));
  if (!trimmed('R2_ENDPOINT') && !trimmed('R2_ACCOUNT_ID')) missing.push('R2_ACCOUNT_ID');
  if (trimmed('R2_PUBLIC_URL') && !isPublicR2Configured()) missing.push('R2_PUBLIC_URL (https)');
  if (trimmed('R2_PUBLIC_BUCKET') && trimmed('R2_PUBLIC_BUCKET') === trimmed('R2_BUCKET')) {
    missing.push('R2_PUBLIC_BUCKET (must differ from the private R2_BUCKET)');
  }
  return missing;
}

let r2Client = null;
function getR2Client() {
  if (!r2Client) {
    const endpoint = trimmed('R2_ENDPOINT') || `https://${trimmed('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`;
    r2Client = new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId: trimmed('R2_ACCESS_KEY_ID'),
        secretAccessKey: trimmed('R2_SECRET_ACCESS_KEY')
      }
    });
  }
  return r2Client;
}

function bucketFor(category) {
  if (!PUBLIC_CATEGORIES.has(category)) return trimmed('R2_BUCKET');
  if (!isPublicR2Configured()) {
    throw userError('Public image storage is not configured.', 503);
  }
  return trimmed('R2_PUBLIC_BUCKET');
}

function normalizeMime(mimeType = '') {
  return String(mimeType).split(';')[0].trim().toLowerCase();
}

function verifyMagicBytes(buffer, ext) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    throw userError('Uploaded file is empty or unreadable.');
  }
  const head4 = buffer.subarray(0, 4);
  if (ext === '.pdf') {
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw userError('Invalid PDF signature.');
    }
  } else if (ext === '.docx') {
    if (head4[0] !== 0x50 || head4[1] !== 0x4b) {
      throw userError('Invalid DOCX archive signature.');
    }
  } else if (ext === '.png') {
    if (head4[0] !== 0x89 || head4[1] !== 0x50 || head4[2] !== 0x4e || head4[3] !== 0x47) {
      throw userError('Invalid PNG image signature.');
    }
  } else if (ext === '.jpg' || ext === '.jpeg') {
    if (head4[0] !== 0xff || head4[1] !== 0xd8 || head4[2] !== 0xff) {
      throw userError('Invalid JPEG image signature.');
    }
  } else if (ext === '.webp') {
    const riff = buffer.subarray(0, 4).toString('ascii');
    const webp = buffer.subarray(8, 12).toString('ascii');
    if (riff !== 'RIFF' || webp !== 'WEBP') {
      throw userError('Invalid WebP image signature.');
    }
  } else if (ext === '.webm' && !head4.equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
    throw userError('Invalid WebM signature.');
  } else if (ext === '.mp4' && buffer.subarray(4, 8).toString('ascii') !== 'ftyp') {
    throw userError('Invalid MP4 signature.');
  }
}

export function validateUpload({ buffer, originalName, mimeType, category }) {
  const rule = CATEGORY_RULES[category];
  if (!rule) {
    throw userError(`Unsupported storage category: ${category}`);
  }
  if (!buffer || buffer.length === 0) {
    throw userError('File buffer is empty.');
  }
  if (buffer.length > rule.maxBytes) {
    const maxMb = (rule.maxBytes / (1024 * 1024)).toFixed(1);
    throw userError(`File exceeds ${maxMb} MB limit for ${category}.`);
  }

  const cleanMime = normalizeMime(mimeType);
  let ext = path.extname(originalName || '').toLowerCase();
  if (!ext && category === 'recording') {
    if (cleanMime === 'video/webm') ext = '.webm';
    else if (cleanMime === 'video/mp4') ext = '.mp4';
  }
  if (!rule.extensions.includes(ext)) {
    throw userError(`Invalid file extension (${ext || 'none'}). Allowed: ${rule.extensions.join(', ')}`);
  }

  if (cleanMime && cleanMime !== 'application/octet-stream' && !rule.mimeTypes.includes(cleanMime)) {
    throw userError(`Unsupported MIME type (${cleanMime}) for ${category}.`);
  }

  const mime = { '.pdf': 'application/pdf', '.docx': rule.mimeTypes[1], '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm' }[ext];
  if (cleanMime && cleanMime !== 'application/octet-stream' && cleanMime !== mime) throw userError('File type does not match extension.');
  verifyMagicBytes(buffer, ext);

  return {
    rule,
    ext,
    resolvedMime: mime
  };
}

function sanitizeSlugSegment(val) {
  return String(val || 'anon')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 48);
}

/**
 * Uploads to Cloudflare R2 (private bucket for resumes/recordings, public bucket for photos/logos).
 * Local disk is only used in development.
 * Strictly stores ONLY URL + metadata in storage_objects (never binary in primary DB).
 */
export async function uploadAsset({
  buffer,
  originalName = 'asset.bin',
  mimeType = '',
  category = 'resume',
  ownerId = null,
  companyId = null
}) {
  const { rule, ext, resolvedMime } = validateUpload({
    buffer,
    originalName,
    mimeType,
    category
  });

  const provider = getActiveProvider();
  const ownerSegment = sanitizeSlugSegment(companyId || ownerId || 'shared');
  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const storageKey = `${rule.folder}/${ownerSegment}/${uniqueName}`;

  const id = `obj-${crypto.randomUUID()}`;
  const privateUrl = ['resume','recording'].includes(category) ? `/api/assets/${id}` : null;
  let url;

  let bucket = null;
  if (provider === 'r2') {
    bucket = bucketFor(category);
    await getR2Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: buffer,
        ContentType: resolvedMime,
        ...(privateUrl ? { ContentDisposition: 'attachment' } : { CacheControl: 'public, max-age=31536000, immutable' })
      })
    );
    url = privateUrl || `${trimmed('R2_PUBLIC_URL').replace(/\/$/, '')}/${storageKey}`;
  } else {
    const root = getLocalUploadRoot();
    const targetPath = path.join(root, storageKey);
    await fsp.mkdir(path.dirname(targetPath), { recursive: true });
    await fsp.writeFile(targetPath, buffer);
    const serverPublicUrl = trimmed('SERVER_PUBLIC_URL').replace(/\/$/, '');
    url = serverPublicUrl ? `${serverPublicUrl}/uploads/${storageKey}` : `/uploads/${storageKey}`;
  }

  const record = {
    id,
    ownerId,
    companyId,
    category,
    provider,
    ...(bucket ? { bucket } : {}),
    storageKey,
    url: privateUrl || url,
    originalName: path.basename(originalName),
    mimeType: resolvedMime,
    sizeBytes: buffer.length,
    uploadedAt: new Date().toISOString()
  };

  await upsert('storage_objects', record.id, record);
  return record;
}

/**
 * Deletes an uploaded object from its backing storage provider and removes metadata.
 */
export async function shortLivedDownload(asset) {
  if (asset.provider !== 'r2') throw new Error('Unsupported storage provider.');
  return getSignedUrl(
    getR2Client(),
    new GetObjectCommand({
      Bucket: asset.bucket || trimmed('R2_BUCKET'),
      Key: asset.storageKey,
      ResponseContentDisposition: 'attachment'
    }),
    { expiresIn: 60 }
  );
}

export async function deleteAsset(storageKeyOrId) {
  if (!storageKeyOrId) return false;

  let record = await getById('storage_objects', storageKeyOrId);
  if (!record) {
    record = await findOne('storage_objects', 'storageKey', storageKeyOrId);
  }
  if (!record) {
    record = await findOne('storage_objects', 'url', storageKeyOrId);
  }

  const provider = record?.provider || getActiveProvider();
  const storageKey = record?.storageKey || storageKeyOrId;

  try {
    if (provider === 'r2') {
      if (isR2Configured()) {
        const bucket = record?.bucket || (record?.category ? bucketFor(record.category) : trimmed('R2_BUCKET'));
        await getR2Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: storageKey }));
      }
    } else if (provider === 'local') {
      const root = getLocalUploadRoot();
      const targetPath = path.resolve(root, storageKey);
      if (targetPath.startsWith(root) && fs.existsSync(targetPath)) {
        await fsp.unlink(targetPath);
      }
    }
  } catch (err) {
    console.warn('[Storage] Object delete failed:', err?.name || 'error');
  }

  if (record?.id) {
    await remove('storage_objects', record.id);
  }
  return true;
}

/**
 * Computes live storage utilization and MVP 23GB capacity + R2 vs S3 cost analytics.
 */
export async function getStorageCapacityMetrics() {
  const [objects, companies, profiles, users, jobs] = await Promise.all([
    list('storage_objects'),
    list('companies'),
    list('candidate_profiles'),
    list('users'),
    list('jobs')
  ]);

  const sumBytes = cat =>
    objects
      .filter(o => o.category === cat)
      .reduce((acc, o) => acc + Number(o.sizeBytes || 0), 0);

  const countCat = cat => objects.filter(o => o.category === cat).length;

  const resumeBytes = sumBytes('resume');
  const photoBytes = sumBytes('photo');
  const companyMediaBytes = sumBytes('company_media');
  const recordingBytes = sumBytes('recording');

  const seekerCount = Math.max(
    profiles.length,
    users.filter(u => u.role === 'candidate').length
  );
  const companyCount = companies.length;
  const jobCount = jobs.length;

  // 20 KB per DB text entity estimate from Storage Plan
  const dbTextBytes = (seekerCount + companyCount + jobCount) * 20 * 1024;
  const totalObjectBytes = resumeBytes + photoBytes + companyMediaBytes + recordingBytes;
  const totalCombinedBytes = totalObjectBytes + dbTextBytes;
  const toGb = bytes => Number((bytes / (1024 * 1024 * 1024)).toFixed(4));
  const toMb = bytes => Number((bytes / (1024 * 1024)).toFixed(2));

  const totalUsedGb = toGb(totalCombinedBytes);
  const mvpTotalGb = MVP_CAPACITY_BASELINE.totalCapacityGb;

  return {
    activeProvider: getActiveProvider(),
    urlOnlyDbEnforced: true,
    mvpTargets: {
      companies: { current: companyCount, target: MVP_CAPACITY_BASELINE.targetCompanies },
      seekers: { current: seekerCount, target: MVP_CAPACITY_BASELINE.targetSeekers },
      jobs: { current: jobCount, target: MVP_CAPACITY_BASELINE.targetJobs },
      totalCapacityGb: mvpTotalGb
    },
    usage: {
      totalObjects: objects.length,
      totalObjectMb: toMb(totalObjectBytes),
      totalDbTextMb: toMb(dbTextBytes),
      totalUsedGb,
      utilizationPct: Number(((totalUsedGb / mvpTotalGb) * 100).toFixed(2))
    },
    categories: {
      resumes: {
        count: countCat('resume'),
        usedMb: toMb(resumeBytes),
        estPerFileMb: MVP_CAPACITY_BASELINE.breakdown.resumes.estSizeMb,
        maxCapMb: MVP_CAPACITY_BASELINE.breakdown.resumes.maxCapMb,
        targetGb: MVP_CAPACITY_BASELINE.breakdown.resumes.targetGb
      },
      photos: {
        count: countCat('photo'),
        usedMb: toMb(photoBytes),
        estPerFileMb: MVP_CAPACITY_BASELINE.breakdown.photos.estSizeMb,
        maxCapMb: MVP_CAPACITY_BASELINE.breakdown.photos.maxCapMb,
        targetGb: MVP_CAPACITY_BASELINE.breakdown.photos.targetGb
      },
      companyMedia: {
        count: countCat('company_media'),
        usedMb: toMb(companyMediaBytes),
        estPerCompanyMb: MVP_CAPACITY_BASELINE.breakdown.companyMedia.estSizeMb,
        maxCapMb: MVP_CAPACITY_BASELINE.breakdown.companyMedia.maxCapMb,
        targetGb: MVP_CAPACITY_BASELINE.breakdown.companyMedia.targetGb
      },
      recordings: {
        count: countCat('recording'),
        usedMb: toMb(recordingBytes)
      },
      dbText: {
        entities: seekerCount + companyCount + jobCount,
        usedMb: toMb(dbTextBytes),
        estKbPerRecord: MVP_CAPACITY_BASELINE.breakdown.dbText.estSizeKb,
        targetGb: MVP_CAPACITY_BASELINE.breakdown.dbText.targetGb
      }
    },
    costComparison: {
      cloudflareR2: {
        label: 'Cloudflare R2',
        rateInrPerGb: MVP_CAPACITY_BASELINE.pricingInrPerGb.r2,
        mvpMonthlyInr: Number((mvpTotalGb * MVP_CAPACITY_BASELINE.pricingInrPerGb.r2).toFixed(2)),
        currentMonthlyInr: Number((totalUsedGb * MVP_CAPACITY_BASELINE.pricingInrPerGb.r2).toFixed(2)),
        egressPolicy: 'Zero Egress Fees (₹0)',
        recommended: true
      },
      awsS3: {
        label: 'AWS S3',
        rateInrPerGb: MVP_CAPACITY_BASELINE.pricingInrPerGb.s3,
        mvpMonthlyInr: Number((mvpTotalGb * MVP_CAPACITY_BASELINE.pricingInrPerGb.s3).toFixed(2)),
        currentMonthlyInr: Number((totalUsedGb * MVP_CAPACITY_BASELINE.pricingInrPerGb.s3).toFixed(2)),
        egressPolicy: 'Data egress charges apply on recruiter downloads',
        recommended: false
      },
      firebaseRender: {
        label: 'Firebase Storage / Render Disk',
        configured: false,
        note: 'Not used. Jobify stores files in Cloudflare R2 (local disk only during development).'
      }
    }
  };
}
