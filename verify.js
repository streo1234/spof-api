import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method Not Allowed' });

  const { key, hwid } = req.body;
  if (!hwid) return res.status(400).json({ success: false, message: 'HWID okunamadı.' });

  const { data: adminCheck } = await supabase
    .from('licenses')
    .select('*')
    .eq('hwid', hwid)
    .eq('is_admin', true)
    .single();

  if (adminCheck) {
    return res.status(200).json({ success: true, message: 'Admin cihaz doğrulandı.', remaining: 'Sınırsız (Admin)' });
  }

  if (!key) {
    return res.status(200).json({ success: false, require_key: true, message: 'Lisans anahtarı gerekli.' });
  }

  const { data: license, error } = await supabase
    .from('licenses')
    .select('*')
    .eq('license_key', key)
    .single();

  if (error || !license) {
    return res.status(200).json({ success: false, message: 'Geçersiz lisans anahtarı.' });
  }

  if (license.is_banned) {
    return res.status(200).json({ success: false, message: 'Bu lisans yasaklanmış.' });
  }

  const now = new Date();

  if (!license.hwid) {
    let expiresAt = null;
    if (license.plan_type === '1_day') {
      expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    } else if (license.plan_type === '7_days') {
      expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    }

    await supabase
      .from('licenses')
      .update({ hwid: hwid, expires_at: expiresAt })
      .eq('id', license.id);

    return res.status(200).json({ success: true, message: 'Lisans aktif edildi!', remaining: license.plan_type });
  }

  if (license.hwid !== hwid) {
    return res.status(200).json({ success: false, message: 'Bu key başka bir bilgisayara kayıtlı (HWID Uyuşmazlığı).' });
  }

  if (license.expires_at && new Date(license.expires_at) < now) {
    return res.status(200).json({ success: false, message: 'Lisans süreniz dolmuş.' });
  }

  return res.status(200).json({ success: true, message: 'Giriş başarılı!', remaining: license.expires_at || 'Lifetime' });
}