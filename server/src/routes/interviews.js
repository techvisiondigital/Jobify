import express from 'express';
import { clientMessage } from '../utils/errors.js';
import crypto from 'crypto';
import multer from 'multer';
import { list, upsert, update, appendSystemLog } from '../data/store.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadAsset, deleteAsset } from '../services/storageService.js';

const router = express.Router();

let lastSignalSeq = 0;
function nextSignalSeq() {
  const now = Date.now();
  lastSignalSeq = now > lastSignalSeq ? now : lastSignalSeq + 1;
  return lastSignalSeq;
}

const recordingUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 2, fields: 12, parts: 14, fieldSize: 8192, fieldNameSize: 100, fileSize: 25 * 1024 * 1024 } // 25 MB WebM/MP4 recording cap
});

function handleMulter(middleware) {
  return (req, res, next) => {
    middleware(req, res, err => {
      if (err) {
        const msg =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Interview recording exceeds the 25 MB limit.'
            : err.message || 'Invalid recording upload.';
        return res.status(400).json({ error: msg });
      }
      return next();
    });
  };
}

async function findInterviewByRoomOrId(roomId) {
  const clean = decodeURIComponent(roomId || '').trim();
  const interviews = await list('interviews');
  return interviews.find(i => i.roomId === clean || i.id === clean) || null;
}

export function mayJoin(user, interview) {
  return Boolean(user && interview && (user.id === interview.recruiterId || user.id === interview.candidateUserId ||
    (!interview.candidateUserId && user.emailVerified && user.email && user.email.toLowerCase() === interview.candidateEmail?.toLowerCase())));
}
router.use(requireAuth);
async function roomAccess(req, res, next) {
  try {
    const room = await findInterviewByRoomOrId(req.params.roomId);
    if (!mayJoin(req.user, room)) return res.status(404).json({ error: 'Interview unavailable.' });
    req.room = room;
    next();
  } catch (err) { next(err); }
}

// GET /api/interviews/:roomId — room metadata for WebRTC Video Interview Room
router.get('/:roomId', roomAccess, async (req, res) => {
  try {
    const interview = await findInterviewByRoomOrId(req.params.roomId);
    if (!interview) {
      return res.status(404).json({ error: 'Interview room not found' });
    }
    res.json({ interview, room: interview });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/interviews/:roomId/signal — persist WebRTC SDP offer/answer/ICE signal
router.post('/:roomId/signal', roomAccess, async (req, res) => {
  try {
    const roomId = req.room.roomId;
    const { type, payload, senderId } = req.body || {};
    if (!type) {
      return res.status(400).json({ error: 'Signal type is required.' });
    }

    const seq = nextSignalSeq();
    const signal = {
      id: `sig-${seq}-${crypto.randomBytes(3).toString('hex')}`,
      roomId,
      seq,
      senderId: `${req.user.id}:${String(senderId || '').slice(0, 50)}`,
      senderName: req.user.name,
      signalType: type,
      type,
      payload: payload || null,
      createdAt: new Date().toISOString()
    };

    await upsert('interview_signals', signal.id, signal);
    res.status(201).json({ ok: true, signal });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/interviews/:roomId/signals — poll peer signals after ?since=<seq>&peerId=<id>
router.get('/:roomId/signals', roomAccess, async (req, res) => {
  try {
    const roomId = req.room.roomId;
    const since = Number(req.query.since || 0);
    const peerId = String(req.query.peerId || '').trim();

    const all = await list('interview_signals');
    const signals = all
      .filter(s => {
        if (s.roomId !== roomId) return false;
        const seqVal = Number(s.seq || Date.parse(s.createdAt) || 0);
        if (seqVal <= since) return false;
        if (peerId && s.senderId === `${req.user.id}:${peerId}`) return false;
        return true;
      })
      .sort((a, b) => Number(a.seq || 0) - Number(b.seq || 0));

    res.json({ signals });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/interviews/:roomId/recording — upload WebM/MP4 recording via storageService (URL-only in DB)
router.post(
  '/:roomId/recording',
  roomAccess,
  handleMulter(recordingUpload.single('recording')),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please attach a WebM or MP4 video recording.' });
      }

      const roomId = req.room.roomId;
      const interview = await findInterviewByRoomOrId(roomId);

      const asset = await uploadAsset({
        buffer: req.file.buffer,
        originalName: req.file.originalname || `interview-${roomId}.webm`,
        mimeType: req.file.mimetype || 'video/webm',
        category: 'recording',
        ownerId: req.user?.id || `room-${roomId}`,
        companyId: interview?.companyId || null
      });

      if (interview?.recordingStorageKey && interview.recordingStorageKey !== asset.storageKey) {
        await deleteAsset(interview.recordingStorageKey).catch(() => {});
      }

      let updatedInterview = interview;
      if (interview) {
        updatedInterview = await update('interviews', interview.id, {
          recordingUrl: asset.url,
          recordingStorageKey: asset.storageKey,
          storageProvider: asset.provider,
          recordingDurationSeconds: Number(req.body?.durationSeconds || 0),
          status: 'Completed'
        });
      }

      await appendSystemLog(
        'success',
        `Interview recording uploaded for room ${roomId} via ${asset.provider} (${Math.round(asset.sizeBytes / 1024)} KB)`
      );

      return res.status(201).json({
        ok: true,
        recordingUrl: asset.url,
        url: asset.url,
        storageProvider: asset.provider,
        sizeBytes: asset.sizeBytes,
        interview: updatedInterview
      });
    } catch (err) {
      return res.status(400).json({ error: clientMessage(err, 'Recording upload failed. Please try again.') });
    }
  }
);

export default router;
