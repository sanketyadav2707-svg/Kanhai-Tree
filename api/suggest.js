module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ ok: false, error: 'Server database config missing' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const fullName = String(body.full_name || '').trim().slice(0, 120);
    const submittedBy = String(body.submitted_by || '').trim().slice(0, 100);

    if (!fullName || !submittedBy) {
      return res.status(400).json({ ok: false, error: 'Naam aur bhejne wale ka naam zaroori hai' });
    }

    const payload = {
      type: body.type === 'edit' ? 'edit' : 'new',
      target_member_id: body.target_member_id ? String(body.target_member_id).trim().slice(0, 40) : null,
      full_name: fullName,
      father_name: body.father_name ? String(body.father_name).trim().slice(0, 120) : null,
      thok: body.thok ? String(body.thok).trim().slice(0, 80) : null,
      details: body.details ? String(body.details).trim().slice(0, 600) : null,
      submitted_by: submittedBy,
      contact_note: body.contact_note ? String(body.contact_note).trim().slice(0, 100) : null,
      status: 'pending'
    };

    const response = await fetch(`${supabaseUrl}/rest/v1/suggestions`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      return res.status(502).json({ ok: false, error: 'Could not save suggestion' });
    }

    return res.status(201).json({ ok: true, message: 'Request admin approval ke liye bhej di gayi hai.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Invalid request data' });
  }
};
