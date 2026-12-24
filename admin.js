import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const DURATIONS = {
  '1d': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  lifetime: null,
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const pass = req.headers['x-admin-password'];
  if (!pass || pass !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { action, plan_type = '1d' } = req.body || {};
  if (action !== 'create' || !(plan_type in DURATIONS)) {
    return res.status(400).json({ error: 'Invalid request' });
  }

  const raw = crypto.randomBytes(6).toString('hex').toUpperCase();
  const license_key = `SPOF-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;

  const ms = DURATIONS[plan_type];
  const expires_at = ms ? new Date(Date.now() + ms).toISOString() : null;

  const { data, error } = await supabase
    .from('licenses')
    .insert({
      license_key,
      plan_type,
      expires_at,
      hwid: null,
      is_admin: false,
      is_banned: false,
    })
    .select()
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ ok: true, license: data });
}