import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const adminPassword = process.env.ADMIN_PASSWORD;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

const DURATIONS = {
  '1d': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  lifetime: null,
};

function safeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ error: 'Missing Supabase environment variables' });
  }

  if (!adminPassword) {
    return res.status(500).json({ error: 'Missing ADMIN_PASSWORD environment variable' });
  }

  const rawHeader = req.headers['x-admin-password'];
  const pass = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

  if (!safeCompare(pass, adminPassword)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { action, plan_type = '1d' } = body;

  if (action !== 'create' || !Object.prototype.hasOwnProperty.call(DURATIONS, plan_type)) {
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

  return res.status(200).json({
    ok: true,
    license_key: data.license_key,
    license: data,
  });
}
