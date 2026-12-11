import express from 'express';
import crypto from 'crypto';
import { list, getById, findOne, upsert, update, appendSystemLog } from '../data/store.js';
import { attachUser, requireAuth } from '../middleware/auth.js';
import { indexCandidate } from '../services/searchService.js';

const router = express.Router();

function sanitizeQuestions(questions = []) {
  return questions.map(q => {
    const safe = { ...q };
    delete safe.correctIndex;
    return safe;
  });
}

// GET /api/assessments — list timed skill assessments (+ user's attempts & badges if authenticated)
router.get('/', attachUser, async (req, res) => {
  try {
    const rawAssessments = await list('skill_assessments');
    const assessments = rawAssessments.map(a => ({
      ...a,
      questionCount: Array.isArray(a.questions) ? a.questions.length : 0,
      questions: sanitizeQuestions(a.questions || [])
    }));

    let attempts = [];
    let earnedBadges = [];
    if (req.user) {
      const allAttempts = await list('assessment_attempts');
      attempts = allAttempts
        .filter(att => att.userId === req.user.id)
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      earnedBadges = Array.isArray(req.user.verifiedBadges) ? req.user.verifiedBadges : [];
    }

    res.json({ assessments, attempts, recentAttempts: attempts, earnedBadges });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/assessments/:id/start — start a timed skill verification quiz
router.post('/:id/start', requireAuth, async (req, res) => {
  try {
    const assessment = await getById('skill_assessments', req.params.id);
    if (!assessment) {
      return res.status(404).json({ error: 'Skill assessment not found' });
    }

    const durationSeconds = Number(assessment.durationSeconds || 300);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationSeconds * 1000).toISOString();

    const attempt = {
      id: `att-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      assessmentId: assessment.id,
      assessmentTitle: assessment.title,
      skillName: assessment.skillName,
      badgeLabel: assessment.badgeLabel || `Verified: ${assessment.skillName}`,
      userId: req.user.id,
      status: 'in_progress',
      score: 0,
      passed: false,
      startedAt: now.toISOString(),
      expiresAt,
      createdAt: now.toISOString()
    };

    await upsert('assessment_attempts', attempt.id, attempt);
    const safeQuestions = sanitizeQuestions(assessment.questions || []);

    res.status(201).json({
      attemptId: attempt.id,
      attempt,
      assessment: { ...assessment, questions: safeQuestions },
      questions: safeQuestions,
      durationSeconds,
      expiresAt
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/assessments/attempts/:attemptId/submit — grade answers & award Verified skill badge
router.post('/attempts/:attemptId/submit', requireAuth, async (req, res) => {
  try {
    const attempt = await getById('assessment_attempts', req.params.attemptId);
    if (!attempt) {
      return res.status(404).json({ error: 'Assessment attempt not found' });
    }
    if (attempt.userId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have permission to submit this attempt' });
    }

    if (attempt.status === 'completed') {
      return res.json({
        ok: true,
        attemptId: attempt.id,
        score: attempt.score,
        percentage: attempt.score,
        correctCount: attempt.correctCount || 0,
        totalQuestions: attempt.totalQuestions || 0,
        passingScore: attempt.passingScore || 70,
        passed: attempt.passed,
        badgeAwarded: attempt.badgeAwarded || null,
        earnedBadges: req.user.verifiedBadges || [],
        breakdown: attempt.breakdown || []
      });
    }

    const assessment = await getById('skill_assessments', attempt.assessmentId);
    if (!assessment) {
      return res.status(404).json({ error: 'Associated skill assessment not found' });
    }

    const questions = Array.isArray(assessment.questions) ? assessment.questions : [];
    const rawAnswers = req.body?.answers || {};
    const timedOut =
      Boolean(req.body?.timedOut) ||
      (attempt.expiresAt ? Date.now() > new Date(attempt.expiresAt).getTime() + 15000 : false);

    let correctCount = 0;
    const breakdown = questions.map((q, idx) => {
      const selectedRaw = Array.isArray(rawAnswers) ? rawAnswers[idx] : rawAnswers[q.id];
      const selectedIndex =
        selectedRaw !== undefined && selectedRaw !== null && selectedRaw !== ''
          ? Number(selectedRaw)
          : null;
      const isCorrect = selectedIndex === Number(q.correctIndex);
      if (isCorrect) correctCount += 1;
      return {
        questionId: q.id,
        prompt: q.prompt,
        selectedIndex,
        correctIndex: q.correctIndex,
        isCorrect
      };
    });

    const totalQuestions = questions.length;
    const score = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
    const passingScore = Number(assessment.passingScore || 70);
    const passed = !timedOut && score >= passingScore;
    const badgeLabel = assessment.badgeLabel || `Verified: ${assessment.skillName}`;

    let earnedBadges = Array.isArray(req.user.verifiedBadges) ? [...req.user.verifiedBadges] : [];
    if (passed && !earnedBadges.includes(badgeLabel)) {
      earnedBadges.push(badgeLabel);
      await update('users', req.user.id, { verifiedBadges: earnedBadges });

      const profile =
        (await findOne('candidate_profiles', 'userId', req.user.id)) ||
        (await getById('candidate_profiles', `prof-${req.user.id}`));
      if (profile) {
        const nextSkills = Array.from(
          new Set([...(profile.skills || []), assessment.skillName].filter(Boolean))
        );
        const updatedProfile = await update('candidate_profiles', profile.id, {
          verifiedBadges: earnedBadges,
          skills: nextSkills
        });
        if (updatedProfile) {
          await indexCandidate(updatedProfile).catch(() => {});
        }
      }
    }

    const completedAt = new Date().toISOString();
    await update('assessment_attempts', attempt.id, {
      status: 'completed',
      score,
      correctCount,
      totalQuestions,
      passingScore,
      passed,
      timedOut,
      badgeAwarded: passed ? badgeLabel : null,
      breakdown,
      completedAt
    });

    await appendSystemLog(
      passed ? 'success' : 'info',
      `${req.user.name} completed "${assessment.title}" with score ${score}% (${passed ? `awarded ${badgeLabel}` : 'below pass threshold'})`
    );

    return res.json({
      ok: true,
      attemptId: attempt.id,
      score,
      percentage: score,
      correctCount,
      totalQuestions,
      passingScore,
      passed,
      timedOut,
      badgeAwarded: passed ? badgeLabel : null,
      earnedBadges,
      breakdown
    });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

export default router;
