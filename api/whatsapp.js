import { db } from './_db.js';
import { getOpenWaUrl, getOpenWaKey } from './_config.js';

const SESSION = process.env.OPENWA_SESSION || 'default';

async function gw(path, options = {}) {
  const BASE = getOpenWaUrl().replace(/\/$/, '');
  const KEY = getOpenWaKey();
  if (!BASE) throw new Error('OPENWA_URL is not configured');
  
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(KEY ? { 'x-api-key': KEY, Authorization: `Bearer ${KEY}` } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) {
    const err = new Error(`OpenWA ${res.status}: ${text.slice(0, 200)}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export default async function handler(req, res) {
  const { action } = req.query;

  try {
    if (req.method === 'GET' && action === 'status') {
      const data = await gw(`/api/${SESSION}/status`);
      return res.status(200).json(data);
    }

    if (req.method === 'GET' && action === 'qr') {
      const data = await gw(`/api/${SESSION}/auth/qr`);
      return res.status(200).json(data);
    }

    if (req.method === 'POST' && action === 'send') {
      const { to, message } = req.body || {};
      if (!to || !message) return res.status(400).json({ error: 'to and message are required' });
      const phone = String(to).replace(/\D/g, '');
      const data = await gw(`/api/${SESSION}/chats/send`, {
        method: 'POST',
        body: JSON.stringify({ jid: `${phone}@s.whatsapp.net`, message }),
      });
      return res.status(200).json(data);
    }

    if (req.method === 'POST' && action === 'notify-booking') {
      const { ownerPhone, propertyName, studentName } = req.body || {};
      if (!ownerPhone) return res.status(400).json({ error: 'ownerPhone is required' });
      const text = `New booking request for ${propertyName || 'your property'} from ${studentName || 'a student'} via RoomZy.`;
      const phone = String(ownerPhone).replace(/\D/g, '');
      const data = await gw(`/api/${SESSION}/chats/send`, {
        method: 'POST',
        body: JSON.stringify({ jid: `${phone}@s.whatsapp.net`, message: text }),
      });
      return res.status(200).json(data);
    }

    res.setHeader('Allow', ['GET', 'POST']);
    return res.status(405).json({ error: `Method/Action not allowed` });
  } catch (e) {
    const status = e.status || 500;
    return res.status(status).json({ error: e.message, data: e.data });
  }
}
