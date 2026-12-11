import express from 'express';
import { list, findOne, upsert, appendSystemLog } from '../data/store.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { sendEmail } from '../services/notificationService.js';

const router = express.Router();

// POST /api/contact — submit support ticket or employer/partner inquiry
router.post('/', async (req, res) => {
  try {
    const {
      name,
      email,
      company = '',
      sourcingNeeds = '',
      subject = '',
      message,
      type
    } = req.body || {};

    if (!name?.trim() || !email?.trim() || !message?.trim()) {
      return res.status(400).json({ error: 'Name, email, and message are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const ticketType = type === 'sponsor' || type === 'partner' ? 'sponsor' : 'support';

    const ticket = {
      id: `ticket-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: name.trim(),
      email: cleanEmail,
      company: String(company || '').trim(),
      sourcingNeeds: String(sourcingNeeds || '').trim(),
      subject:
        String(subject || '').trim() ||
        (ticketType === 'sponsor' && company
          ? `Employer Inquiry — ${String(company).trim()}`
          : 'Jobify Support Ticket'),
      message: message.trim(),
      type: ticketType,
      status: 'Open',
      adminNote: '',
      createdAt: new Date().toISOString()
    };

    await upsert('support_tickets', ticket.id, ticket);
    await appendSystemLog('info', `New ${ticket.type} ticket from ${ticket.email}`);

    await sendEmail({
      to: cleanEmail,
      subject: `Jobify Support Ticket Received (${ticket.id})`,
      text: `Hi ${ticket.name}, we received your request ("${ticket.subject}"). Our team will respond shortly.`,
      templateType: 'support_ticket_ack',
      meta: { ticketId: ticket.id }
    }).catch(() => {});

    res.status(201).json({ ok: true, ticket });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/contact/newsletter — subscribe to Jobify talent & hiring updates
router.post('/newsletter', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }

    const existing = await findOne('newsletter_subscribers', 'email', email);
    if (existing) {
      return res.json({
        ok: true,
        alreadySubscribed: true,
        email,
        message: 'You are already subscribed to Jobify updates.'
      });
    }

    const subscriber = {
      id: `sub-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      email,
      source: req.body?.source || 'footer',
      createdAt: new Date().toISOString()
    };

    await upsert('newsletter_subscribers', subscriber.id, subscriber);
    await appendSystemLog('info', `Newsletter subscriber added: ${email}`);

    await sendEmail({
      to: email,
      subject: 'Welcome to Jobify Career & Hiring Insights',
      text: 'Thank you for subscribing to Jobify updates on top niches, hiring trends, and platform features.',
      templateType: 'newsletter_welcome'
    }).catch(() => {});

    return res.status(201).json({
      ok: true,
      alreadySubscribed: false,
      subscriber,
      message: 'Subscribed to Jobify updates!'
    });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/contact — Admin-only listing of support tickets (fixes unauthenticated PII leak)
router.get('/', requireAuth, requireRole('admin'), async (_req, res) => {
  try {
    const tickets = await list('support_tickets');
    tickets.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    res.json({ tickets, contacts: tickets });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

export default router;
