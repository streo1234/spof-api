import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

export default async function handler(req, res) {
  const adminSecret = req.headers['x-admin-password'];
  if (adminSecret !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Yetkisiz erişim!' });
  }

  if (req.method === 'POST') {
    const { action, plan_type, count, license_id } = req.body;

    if (action === 'generate') {
      const keysToInsert = [];
      const prefix = plan_type === '1_day' ? '1D' : plan_type === '7_days' ? '7D' : 'LIFE';

      for (let i = 0; i < (count || 1); i++) {
        const randomPart = crypto.randomBytes(4).toString('hex').toUpperCase();
        keysToInsert.push({
          license_key: `SPF-${prefix}-${randomPart}`,
          plan_type: plan_type
        });
      }

      const { data, error } = await supabase.from('licenses').insert(keysToInsert).select();
      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ keys: data });
    }

    if (action === 'reset_hwid') {
      await supabase.from('licenses').update({ hwid: null }).eq('id', license_id);
      return res.status(200).json({ success: true });
    }

    if (action === 'ban') {
      await supabase.from('licenses').update({ is_banned: true }).eq('id', license_id);
      return res.status(200).json({ success: true });
    }
  }

  if (req.method === 'GET') {
    const { data } = await supabase.from('licenses').select('*').order('created_at', { ascending: false });
    return res.status(200).json({ licenses: data });
  }
}