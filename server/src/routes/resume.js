import express from 'express';
import { clientMessage } from '../utils/errors.js';
import multer from 'multer';
import { requireAuth, sanitizeUser } from '../middleware/auth.js';
import { findOne, getById, upsert, update, appendSystemLog } from '../data/store.js';
import { DEFAULT_RESUME_BUILDER } from '../data/seedData.js';
import { extractResumeText, analyzeResumeText } from '../services/resumeParser.js';
import { uploadAsset, deleteAsset, validateUpload } from '../services/storageService.js';
import { indexCandidate } from '../services/searchService.js';

const router = express.Router();

const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 2, fields: 12, parts: 14, fieldSize: 8192, fieldNameSize: 100, fileSize: 5 * 1024 * 1024 } // 5 MB hard cap (1 MB MVP target)
});

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 2, fields: 12, parts: 14, fieldSize: 8192, fieldNameSize: 100, fileSize: 1 * 1024 * 1024 } // 1 MB hard cap (0.5 MB MVP target)
});

function handleMulter(middleware) {
  return (req, res, next) => {
    middleware(req, res, err => {
      if (err) {
        const msg =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Uploaded file exceeds the maximum allowed size limit.'
            : err.message || 'Invalid file upload.';
        return res.status(400).json({ error: msg });
      }
      return next();
    });
  };
}

function flattenSkillGroups(skillGroups = {}, fallbackSkills = []) {
  const combined = [
    ...(skillGroups.technical || []),
    ...(skillGroups.frameworks || []),
    ...(skillGroups.tools || []),
    ...(skillGroups.soft || []),
    ...(Array.isArray(fallbackSkills) ? fallbackSkills : [])
  ]
    .map(s => String(s || '').trim())
    .filter(Boolean);
  return [...new Set(combined)];
}

function computeCompletionPct(builderData = {}, user = {}, profile = {}) {
  let score = 0;
  const personal = builderData.personal || {};
  if (personal.name || user.name) score += 10;
  if (personal.email || user.email) score += 10;
  if (personal.phone || user.phone || profile.phone) score += 10;
  if (user.avatar || profile.avatarUrl || profile.avatar) score += 10;
  if (Array.isArray(builderData.education) && builderData.education.length > 0) score += 15;
  if (Array.isArray(builderData.experience) && builderData.experience.length > 0) score += 15;
  if (flattenSkillGroups(builderData.skills, profile.skills).length > 0) score += 10;
  if (
    (builderData.preferences?.workPreference || profile.workPreference) &&
    (builderData.preferences?.preferredLocation || profile.preferredLocation || personal.location)
  ) {
    score += 10;
  }
  if (user.resumeUrl || profile.resumeUrl) score += 10;
  return Math.min(100, score);
}

async function getOrCreateProfile(user) {
  let profile = await findOne('candidate_profiles', 'userId', user.id);
  if (!profile) {
    profile = await getById('candidate_profiles', `prof-${user.id}`);
  }
  return profile;
}

function mergeBuilderFromAnalysis(existingBuilder, analysis, user, profile) {
  const base = existingBuilder || DEFAULT_RESUME_BUILDER;
  const existingPersonal = base.personal || {};
  const contact = analysis.contact || {};

  const skillGroups = analysis.skillGroups || {};
  const existingSkills = base.skills && !Array.isArray(base.skills) ? base.skills : {};

  const mergedSkills = {
    technical: skillGroups.technical?.length ? skillGroups.technical : existingSkills.technical || [],
    frameworks: skillGroups.frameworks?.length ? skillGroups.frameworks : existingSkills.frameworks || [],
    tools: skillGroups.tools?.length ? skillGroups.tools : existingSkills.tools || [],
    soft: skillGroups.soft?.length ? skillGroups.soft : existingSkills.soft || []
  };

  const preferredLoc =
    contact.location ||
    base.preferences?.preferredLocation ||
    profile?.preferredLocation ||
    existingPersonal.location ||
    'Bengaluru, India';

  return {
    personal: {
      name: contact.name || existingPersonal.name || user.name || '',
      email: contact.email || existingPersonal.email || user.email || '',
      phone: contact.phone || existingPersonal.phone || user.phone || '',
      location: contact.location || existingPersonal.location || preferredLoc,
      linkedin: contact.linkedin || existingPersonal.linkedin || '',
      github: contact.github || existingPersonal.github || '',
      portfolio: contact.portfolio || existingPersonal.portfolio || ''
    },
    education:
      Array.isArray(analysis.education) && analysis.education.length > 0
        ? analysis.education
        : Array.isArray(base.education)
          ? base.education
          : [],
    experience:
      Array.isArray(analysis.experience) && analysis.experience.length > 0
        ? analysis.experience
        : Array.isArray(base.experience)
          ? base.experience
          : [],
    skills: mergedSkills,
    certifications: Array.isArray(base.certifications) ? base.certifications : [],
    achievements: Array.isArray(base.achievements) ? base.achievements : [],
    preferences: {
      workPreference: base.preferences?.workPreference || profile?.workPreference || 'hybrid',
      preferredLocation: preferredLoc,
      locationRadiusKm: Number(base.preferences?.locationRadiusKm || profile?.locationRadiusKm || 50),
      expectedSalary: base.preferences?.expectedSalary || profile?.expectedSalary || '',
      searchable: profile?.searchable !== false
    }
  };
}

/**
 * Shared handler for POST /api/resume/upload (and legacy fallback POST /api/resume/analyze).
 * Uploads binary strictly to object storage, stores ONLY cloud URL & metadata in DB,
 * parses sections into resumeBuilderData & candidate_profiles, and reindexes searchService.
 */
async function handleResumeUpload(req, res, { requireFile = true } = {}) {
  try {
    const user = req.user;
    if (requireFile && !req.file) {
      return res.status(400).json({ error: 'Please upload a PDF or DOCX resume file (<= 5 MB).' });
    }

    let asset = null;
    let fileName = req.body?.fileName || user.resumeDetails?.fileName || 'resume.pdf';
    let extractedText = req.body?.text || '';

    if (req.file) {
      fileName = req.file.originalname;

      validateUpload({ buffer: req.file.buffer, originalName: fileName, mimeType: req.file.mimetype, category: 'resume' });
      extractedText = await extractResumeText(req.file.buffer, fileName);
      // Only replace the previous resume after this document passes validation and parsing.
      asset = await uploadAsset({
        buffer: req.file.buffer,
        originalName: fileName,
        mimeType: req.file.mimetype,
        category: 'resume',
        ownerId: user.id
      });

      // Clean up previous resume object if user replaced an uploaded asset
      if (user.resumeStorageKey && user.resumeStorageKey !== asset.storageKey) {
        await deleteAsset(user.resumeStorageKey).catch(() => {});
      }


    }

    const analysis = analyzeResumeText(extractedText, fileName);
    const existingProfile = await getOrCreateProfile(user);
    const resumeBuilderData = mergeBuilderFromAnalysis(
      user.resumeBuilderData,
      analysis,
      user,
      existingProfile
    );

    const resumeUrl = asset?.url || user.resumeUrl || '';
    const storageProvider = asset?.provider || user.storageProvider || user.resumeProvider || 'local';
    const sizeBytes = asset?.sizeBytes || req.file?.size || 0;

    // Never persist raw file buffer in DB — metadata + secure URL only
    const resumeDetails = {
      fileName,
      resumeUrl,
      storageKey: asset?.storageKey || user.resumeStorageKey || null,
      storageProvider,
      provider: storageProvider,
      mimeType: asset?.mimeType || req.file?.mimetype || 'application/pdf',
      sizeBytes,
      uploadedAt: asset?.uploadedAt || new Date().toISOString(),
      atsScore: analysis.atsScore,
      wordCount: analysis.wordCount,
      skills: analysis.skills,
      keywords: analysis.keywords,
      skillGroups: analysis.skillGroups,
      missingKeywords: analysis.missingKeywords,
      improvements: analysis.improvements,
      summary: analysis.summary,
      education: analysis.education,
      experience: analysis.experience,
      contact: analysis.contact
    };

    const flatSkills = flattenSkillGroups(resumeBuilderData.skills, analysis.skills);
    const completionPct = computeCompletionPct(
      resumeBuilderData,
      { ...user, resumeUrl },
      existingProfile || {}
    );

    const updatedUser = await update('users', user.id, {
      name: resumeBuilderData.personal.name || user.name,
      phone: resumeBuilderData.personal.phone || user.phone || '',
      resumeUploaded: true,
      resumeUrl,
      resumeStorageKey: asset?.storageKey || user.resumeStorageKey || null,
      storageProvider,
      resumeProvider: storageProvider,
      resumeDetails,
      resumeBuilderData,
      profileCompletionPct: completionPct
    });

    const profileId = existingProfile?.id || `prof-${user.id}`;
    const expYears =
      analysis.experienceYears ||
      existingProfile?.experienceYears ||
      Math.max(1, resumeBuilderData.experience.length * 2);

    const updatedProfile = await upsert('candidate_profiles', profileId, {
      ...(existingProfile || {}),
      id: profileId,
      userId: user.id,
      name: updatedUser.name,
      title: existingProfile?.title || updatedUser.title || 'Jobify Seeker',
      email: updatedUser.email,
      phone: updatedUser.phone || '',
      avatar: updatedUser.avatar,
      avatarUrl: updatedUser.avatarUrl || updatedUser.avatar,
      workPreference: resumeBuilderData.preferences.workPreference,
      preferredLocation: resumeBuilderData.preferences.preferredLocation,
      location: resumeBuilderData.preferences.preferredLocation,
      locationRadiusKm: resumeBuilderData.preferences.locationRadiusKm,
      expectedSalary: Number(resumeBuilderData.preferences.expectedSalary || existingProfile?.expectedSalary || 0),
      experienceYears: expYears,
      experience: `${expYears} Years`,
      searchable: existingProfile?.searchable !== false,
      skills: flatSkills,
      verifiedBadges: updatedUser.verifiedBadges || existingProfile?.verifiedBadges || [],
      resumeUrl,
      resumeProvider: storageProvider,
      atsScore: analysis.atsScore,
      bio: analysis.summary || existingProfile?.bio || '',
      resumeBuilderData,
      profileCompletionPct: completionPct,
      createdAt: existingProfile?.createdAt || new Date().toISOString()
    });

    await indexCandidate(updatedProfile).catch(() => {});
    await appendSystemLog(
      'success',
      `Jobify AI parsed ${fileName} (ATS ${analysis.atsScore}%) and stored URL via ${storageProvider}`
    );

    return res.json({
      ok: true,
      resumeUrl,
      storageProvider,
      sizeBytes,
      resumeDetails,
      resumeBuilderData,
      profile: updatedProfile,
      user: sanitizeUser(updatedUser)
    });
  } catch (err) {
    return res.status(400).json({ error: clientMessage(err, 'Resume upload failed. Please try again.') });
  }
}

// POST /api/resume/upload
router.post('/upload', requireAuth, handleMulter(resumeUpload.single('resume')), (req, res) =>
  handleResumeUpload(req, res, { requireFile: true })
);

// POST /api/resume/analyze (compatibility alias)
router.post('/analyze', requireAuth, handleMulter(resumeUpload.single('resume')), (req, res) =>
  handleResumeUpload(req, res, { requireFile: false })
);

// POST /api/resume/photo — JPG/PNG/WebP <= 1 MB stored via storageService (URL-only in DB)
router.post('/photo', requireAuth, handleMulter(photoUpload.single('photo')), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please attach a JPG, PNG, or WebP photo file (<= 1 MB).' });
    }

    const user = req.user;
    const asset = await uploadAsset({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      category: 'photo',
      ownerId: user.id
    });

    if (user.avatarStorageKey && user.avatarStorageKey !== asset.storageKey) {
      await deleteAsset(user.avatarStorageKey).catch(() => {});
    }

    const existingProfile = await getOrCreateProfile(user);
    const completionPct = computeCompletionPct(
      user.resumeBuilderData || {},
      { ...user, avatar: asset.url },
      existingProfile || {}
    );

    const updatedUser = await update('users', user.id, {
      avatar: asset.url,
      avatarUrl: asset.url,
      avatarStorageKey: asset.storageKey,
      avatarProvider: asset.provider,
      profileCompletionPct: completionPct
    });

    if (existingProfile) {
      const updatedProfile = await update('candidate_profiles', existingProfile.id, {
        avatar: asset.url,
        avatarUrl: asset.url,
        avatarProvider: asset.provider,
        profileCompletionPct: completionPct
      });
      if (updatedProfile) {
        await indexCandidate(updatedProfile).catch(() => {});
      }
    }

    return res.json({
      ok: true,
      avatarUrl: asset.url,
      url: asset.url,
      storageProvider: asset.provider,
      sizeBytes: asset.sizeBytes,
      user: sanitizeUser(updatedUser)
    });
  } catch (err) {
    return res.status(400).json({ error: clientMessage(err, 'Photo upload failed. Please try again.') });
  }
});

// DELETE /api/resume
router.delete('/', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const targetKey = user.resumeStorageKey || user.resumeDetails?.storageKey || user.resumeUrl;
    if (targetKey) {
      await deleteAsset(targetKey).catch(() => {});
    }

    const existingProfile = await getOrCreateProfile(user);
    const completionPct = computeCompletionPct(
      user.resumeBuilderData || {},
      { ...user, resumeUrl: null },
      { ...(existingProfile || {}), resumeUrl: null }
    );

    const updatedUser = await update('users', user.id, {
      resumeUploaded: false,
      resumeUrl: null,
      resumeStorageKey: null,
      storageProvider: null,
      resumeProvider: null,
      resumeDetails: null,
      profileCompletionPct: completionPct
    });

    if (existingProfile) {
      const updatedProfile = await update('candidate_profiles', existingProfile.id, {
        resumeUrl: null,
        resumeProvider: null,
        profileCompletionPct: completionPct
      });
      if (updatedProfile) {
        await indexCandidate(updatedProfile).catch(() => {});
      }
    }

    return res.json({ ok: true, user: sanitizeUser(updatedUser) });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

export default router;
