import express from 'express';
import { findOne, getById, list } from '../data/store.js';
import { requireAuth } from '../middleware/auth.js';
import { getLocalUploadRoot, shortLivedDownload } from '../services/storageService.js';
import { mayJoin } from './interviews.js';

const router = express.Router();
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const asset = req.params.id === 'legacy'
      ? (req.query.key ? await findOne('storage_objects', 'storageKey', String(req.query.key)) : await findOne('storage_objects', 'url', String(req.query.url || '')))
      : await getById('storage_objects', req.params.id);
    if (!asset || !['resume','recording'].includes(asset.category)) return res.sendStatus(404);
    const user = req.user;
    let allowed = asset.ownerId === user.id;
    if (!allowed && asset.category === 'recording') {
      allowed = mayJoin(user, await findOne('interviews', 'recordingStorageKey', asset.storageKey));
    }
    if (!allowed && asset.category === 'resume' && user.role === 'recruiter' && user.companyId) {
      const [company, profile, applicants, owner] = await Promise.all([
        getById('companies', user.companyId), findOne('candidate_profiles', 'userId', asset.ownerId),
        list('candidates'), getById('users', asset.ownerId)
      ]);
      allowed = !owner?.isBlocked && (applicants.some(c => c.companyId === user.companyId && c.userId === asset.ownerId) ||
        (company?.isVerified === true && profile?.searchable === true));
    }
    if (!allowed) return res.sendStatus(404);
    res.set('Cache-Control', 'private, no-store');
    if (asset.provider !== 'local') return res.json({ downloadUrl: await shortLivedDownload(asset) });
    res.attachment(asset.originalName).type(asset.mimeType);
    return res.sendFile(asset.storageKey, { root: getLocalUploadRoot(), dotfiles: 'deny' });
  } catch (err) { next(err); }
});
export default router;
