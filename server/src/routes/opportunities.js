import express from 'express';
import { list, getById, update } from '../data/store.js';
import { attachUser } from '../middleware/auth.js';

const router = express.Router();

// GET /api/opportunities
router.get('/', async (req, res) => {
  try {
    const { type = 'all', niche = 'all', q = '' } = req.query;
    let opportunities = await list('opportunities');

    if (type && type !== 'all') {
      opportunities = opportunities.filter(opp => opp.type === type);
    }
    if (niche && niche !== 'all') {
      opportunities = opportunities.filter(
        opp => (opp.nicheCategory || '').toLowerCase() === String(niche).toLowerCase()
      );
    }
    if (q && q.trim()) {
      const needle = q.trim().toLowerCase();
      opportunities = opportunities.filter(
        opp =>
          opp.title?.toLowerCase().includes(needle) ||
          opp.organizer?.toLowerCase().includes(needle) ||
          (opp.skills || []).some(s => s.toLowerCase().includes(needle))
      );
    }

    res.json({ opportunities });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/opportunities/:id/register
router.post('/:id/register', attachUser, async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required to register for opportunities.' });
    }

    const opp = await getById('opportunities', req.params.id);
    if (!opp) {
      return res.status(404).json({ error: 'Opportunity not found' });
    }

    const user = req.user;
    const registeredIds = user.registeredOpportunityIds || [];
    if (registeredIds.includes(opp.id)) {
      return res.json({ alreadyRegistered: true, opportunity: opp, registeredOpportunityIds: registeredIds });
    }

    const updatedOpp = await update('opportunities', opp.id, {
      registered: (opp.registered || 0) + 1
    });
    const updatedUserIds = [...registeredIds, opp.id];
    await update('users', user.id, { registeredOpportunityIds: updatedUserIds });

    res.json({
      alreadyRegistered: false,
      opportunity: updatedOpp,
      registeredOpportunityIds: updatedUserIds
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

export default router;
