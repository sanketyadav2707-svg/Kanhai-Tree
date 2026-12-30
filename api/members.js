module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ ok: false, error: 'Server database config missing' });
  }

  try {
    const endpoint = `${supabaseUrl}/rest/v1/members?select=*&order=generation.asc,id.asc`;
    const response = await fetch(endpoint, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ ok: false, error: 'Database fetch failed', details: errText });
    }

    const members = await response.json();

    // Admin se fresh data maanga ho to cache bypass karo, warna Vercel Edge par cache karo
    if (req.query && req.query.fresh === '1') {
      res.setHeader('Cache-Control', 'no-store');
    } else {
      res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    }

    return res.status(200).json({
      ok: true,
      count: members.length,
      members
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
};
