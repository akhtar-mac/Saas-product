import { Router } from 'express';
import { prisma } from '../config/db.js';

const router = Router();

// Public franchise partner inquiry form — old AddInquiryLead (LeadController)
// Partner is resolved via ?ref=CODE (partner_refs.code) or Referer header matching partner_refs.url
router.post('/inquiry', async (req, res) => {
  try {
    const { name, email, contact, service, state, city, ref } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }
    if (!contact || !/^[0-9]{10}$/.test(String(contact).replace(/\D/g, ''))) {
      return res
        .status(400)
        .json({ success: false, message: 'Valid 10-digit contact number is required' });
    }

    const companyId = 'ETax1';
    let userId = 404; // old default_user_id

    // Partner resolution: ref code first, then Referer match (old logic)
    const refCode = String(ref || '').trim();
    if (refCode) {
      const partner: any[] = await prisma.$queryRawUnsafe(
        `SELECT user_id FROM partner_refs WHERE code = ? LIMIT 1`,
        refCode
      );
      if (partner.length) userId = Number(partner[0].user_id);
    }
    if (userId === 404) {
      const referer = String(req.headers.referer || '');
      if (referer) {
        const partner: any[] = await prisma.$queryRawUnsafe(
          `SELECT user_id FROM partner_refs WHERE url = ? LIMIT 1`,
          referer
        );
        if (partner.length) userId = Number(partner[0].user_id);
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      // leads.id / lead_assign.id have no AUTO_INCREMENT in this DB — assign manually
      const maxLead: any[] = await tx.$queryRawUnsafe(
        `SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM leads`
      );
      const leadId = Number(maxLead[0]?.next_id || 1);
      await tx.$queryRawUnsafe(
        `INSERT INTO leads (id, name, email, contact, service, state, city, added_by, lead_type, is_assign, is_customer, is_payment, company_id, date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 2, 1, 0, 0, ?, CURDATE(), NOW(), NOW())`,
        leadId,
        String(name).trim(),
        String(email || '').trim(),
        String(contact).replace(/\D/g, ''),
        String(service || ''),
        String(state || '').trim(),
        String(city || '').trim(),
        userId,
        companyId
      );

      const maxAssign: any[] = await tx.$queryRawUnsafe(
        `SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM lead_assign`
      );
      const assignId = Number(maxAssign[0]?.next_id || 1);
      await tx.$queryRawUnsafe(
        `INSERT INTO lead_assign (id, lead_id, assign_to, lead_type, lead_status, assign_date) VALUES (?, ?, ?, 2, 0, NOW())`,
        assignId,
        leadId,
        userId
      );
      return leadId;
    });

    // Fire-and-forget Brevo email (old afterResponse dispatch) — skip silently if no key
    const customerEmail = String(email || '').trim();
    const apiKey = process.env.BREVO_API_KEY;
    if (customerEmail && apiKey) {
      const serviceName = String(service || 'Service');
      const html = `<html><body style="font-family:Arial,sans-serif">
        <h2>Hello ${String(name).trim()},</h2>
        <p>Thank you for your enquiry regarding <b>${serviceName}</b> with ETaxwala.</p>
        <p>Our team will connect with you shortly.</p>
        <p>Team ETaxwala<br>www.etaxwala.com</p>
      </body></html>`;
      fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: {
            email: process.env.BREVO_SENDER_EMAIL || 'support@etaxwala.com',
            name: 'ETaxwala',
          },
          to: [{ email: customerEmail }],
          subject: 'New Enquiry - ETaxwala',
          htmlContent: html,
        }),
      }).catch(() => {});
    }

    res.json({ success: true, message: 'Your inquiry has been submitted successfully!' });
  } catch (error: any) {
    console.error('Public inquiry error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong' });
  }
});

export default router;
