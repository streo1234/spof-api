import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

const PLAN_MS = {
  '1d': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ valid: false, reason: 'missing_supabase_env' });
  }

  const { license_key, hwid } = req.body || {};
  const normalizedHwid = typeof hwid === 'string' ? hwid.trim() : '';

  if (!normalizedHwid) {
    return res.status(400).json({ valid: false, reason: 'missing_hwid' });
  }

  // Admin HWID kontrolü
  const { data: adminRow, error: adminErr } = await supabase
    .from('licenses')
    .select('*')
    .eq('hwid', normalizedHwid)
    .eq('is_admin', true)
    .maybeSingle();

  if (adminErr) {
    return res.status(500).json({ valid: false, reason: 'db_error', error: adminErr.message });
  }

  if (adminRow && !adminRow.is_banned) {
    return res.status(200).json({ valid: true, admin: true, expires_at: null });
  }

  const normalizedKey = typeof license_key === 'string' ? license_key.trim() : '';
  if (!normalizedKey) {
    return res.status(400).json({ valid: false, reason: 'missing_key' });
  }

  const { data: row, error } = await supabase
    .from('licenses')
    .select('*')
    .eq('license_key', normalizedKey)
    .maybeSingle();

  if (error || !row) {
    return res.status(404).json({ valid: false, reason: 'not_found' });
  }

  if (row.is_banned) {
    return res.status(403).json({ valid: false, reason: 'banned' });
  }

  // İlk kullanımda HWID bağla ve süreyi başlat
  let expiresAt = row.expires_at;
  if (!row.hwid) {
    const ms = PLAN_MS[row.plan_type];
    expiresAt = ms ? new Date(Date.now() + ms).toISOString() : null;

    const { error: upErr } = await supabase
      .from('licenses')
      .update({ hwid: normalizedHwid, expires_at: expiresAt })
      .eq('id', row.id);

    if (upErr) {
      return res.status(500).json({ valid: false, reason: 'update_failed', error: upErr.message });
    }
  } else if (row.hwid !== normalizedHwid) {
    return res.status(403).json({ valid: false, reason: 'hwid_mismatch' });
  }

  if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
    return res.status(403).json({ valid: false, reason: 'expired', expires_at: expiresAt });
  }

  return res.status(200).json({
    valid: true,
    admin: false,
    plan_type: row.plan_type,
    expires_at: expiresAt,
  });
}
