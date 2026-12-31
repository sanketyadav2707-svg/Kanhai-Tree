// ============================================================================
// KANHAI VILLAGE VANSHAVALI — VERCEL ADMIN API
// GitHub file: api/admin.js
// Synced 100% with index.html & supabase_schema.sql
// ============================================================================

const crypto = require('crypto');

function isPasswordValid(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function cleanMember(m) {
  return {
    id: String(m.id || '').trim().toUpperCase().slice(0, 40),
    full_name: String(m.full_name || '').trim().slice(0, 120),
    hindi_name: m.hindi_name ? String(m.hindi_name).trim().slice(0, 120) : '',
    father_id: m.father_id ? String(m.father_id).trim().toUpperCase().slice(0, 40) : null,
    generation: Number.isFinite(Number(m.generation)) ? Number(m.generation) : 1,
    thok: m.thok ? String(m.thok).trim().slice(0, 80) : 'Root (Lohad)',
    thok_hi: m.thok_hi ? String(m.thok_hi).trim().slice(0, 80) : '',
    status: m.status === 'Late' ? 'Late' : 'Living',
    details_en: m.details_en ? String(m.details_en).trim().slice(0, 800) : '',
    details_hi: m.details_hi ? String(m.details_hi).trim().slice(0, 800) : '',
    bio: m.bio ? String(m.bio).trim().slice(0, 800) : ''
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!supabaseUrl || !serviceKey || !adminPassword) {
    return res.status(500).json({ ok: false, error: 'Vercel environment variables missing' });
  }

  const providedPass = req.headers['x-admin-password'];
  if (!isPasswordValid(providedPass, adminPassword)) {
    return res.status(401).json({ ok: false, error: 'Galat Admin Password' });
  }

  const dbHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json'
  };

  try {
    // 1. GET: Pending suggestions aur auth verify
    if (req.method === 'GET') {
      const r = await fetch(
        `${supabaseUrl}/rest/v1/suggestions?status=eq.pending&order=created_at.desc`,
        { headers: dbHeaders }
      );
      const suggestions = r.ok ? await r.json() : [];
      return res.status(200).json({ ok: true, suggestions });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});

    // 2. POST: Add single member / Bulk CSV Import / Update suggestion status
    if (req.method === 'POST') {
      if (body.action === 'add_member') {
        const member = cleanMember(body.member || {});
        if (!member.id || !member.full_name) {
          return res.status(400).json({ ok: false, error: 'ID aur Full Name zaroori hai' });
        }
        const r = await fetch(`${supabaseUrl}/rest/v1/members`, {
          method: 'POST',
          headers: { ...dbHeaders, Prefer: 'resolution=merge-duplicates,return=representation' },
          body: JSON.stringify(member)
        });
        if (!r.ok) return res.status(400).json({ ok: false, error: await r.text() });
        return res.status(200).json({ ok: true, member: (await r.json())[0] });
      }

      if (body.action === 'bulk_import') {
        const rawList = Array.isArray(body.members) ? body.members : [];
        const cleaned = rawList.map(cleanMember).filter(m => m.id && m.full_name);
        if (!cleaned.length) {
          return res.status(400).json({ ok: false, error: 'Valid members nahi mile' });
        }
        const r = await fetch(`${supabaseUrl}/rest/v1/members`, {
          method: 'POST',
          headers: { ...dbHeaders, Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(cleaned)
        });
        if (!r.ok) return res.status(400).json({ ok: false, error: await r.text() });
        return res.status(200).json({ ok: true, imported: cleaned.length });
      }

      if (body.action === 'update_suggestion') {
        const id = Number(body.id);
        const status = body.status === 'approved' ? 'approved' : 'rejected';
        if (!id) return res.status(400).json({ ok: false, error: 'Invalid suggestion ID' });
        const r = await fetch(`${supabaseUrl}/rest/v1/suggestions?id=eq.${id}`, {
          method: 'PATCH',
          headers: { ...dbHeaders, Prefer: 'return=minimal' },
          body: JSON.stringify({ status })
        });
        if (!r.ok) return res.status(400).json({ ok: false, error: await r.text() });
        return res.status(200).json({ ok: true });
      }

      if (body.action === 'delete_batch') {
        const ids = Array.isArray(body.ids)
          ? body.ids.map(x => String(x || '').trim().toUpperCase()).filter(Boolean)
          : [];
        if (!ids.length) return res.status(400).json({ ok: false, error: 'IDs array required' });
        const inList = ids.map(id => `"${id.replace(/"/g, '')}"`).join(',');
        const r = await fetch(`${supabaseUrl}/rest/v1/members?id=in.(${encodeURIComponent(inList)})`, {
          method: 'DELETE',
          headers: dbHeaders
        });
        if (!r.ok) return res.status(400).json({ ok: false, error: await r.text() });
        return res.status(200).json({ ok: true, deleted: ids.length });
      }

      return res.status(400).json({ ok: false, error: 'Unknown action' });
    }

    // 3. PUT: Edit existing member
    if (req.method === 'PUT') {
      const member = cleanMember(body.member || {});
      if (!member.id || !member.full_name) {
        return res.status(400).json({ ok: false, error: 'ID aur Full Name zaroori hai' });
      }
      const r = await fetch(`${supabaseUrl}/rest/v1/members?id=eq.${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        headers: { ...dbHeaders, Prefer: 'return=representation' },
        body: JSON.stringify(member)
      });
      if (!r.ok) return res.status(400).json({ ok: false, error: await r.text() });
      return res.status(200).json({ ok: true, member: (await r.json())[0] });
    }

    // 4. DELETE: Remove member
    if (req.method === 'DELETE') {
      const id = String((req.query && req.query.id) || body.id || '').trim().toUpperCase();
      if (!id) return res.status(400).json({ ok: false, error: 'Member ID required' });
      const r = await fetch(`${supabaseUrl}/rest/v1/members?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: dbHeaders
      });
      if (!r.ok) return res.status(400).json({ ok: false, error: await r.text() });
      return res.status(200).json({ ok: true, deleted: id });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Server error occurred' });
  }
};
