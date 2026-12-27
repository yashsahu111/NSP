// WhatsApp integration via a self-hosted OpenWA gateway.
// Configure the gateway URL and API key via environment variables:
//   OPENWA_URL   e.g. https://wa.yourdomain.com
//   OPENWA_KEY   API key / token issued by your OpenWA instance
//   OPENWA_SESSION  session name (default: "default")
//
// This handler proxies a few safe actions to OpenWA so the frontend never
// needs to know the gateway URL or credentials.

import { db } from './_db.js';

const BASE = "https://formal-prozac-dictionary-coins.trycloudflare.com";
const KEY = "owa_k1_d096e261369963ef92ce20c3e2da81440589addd8aed3b58573b8aee82862bbd";
const SESSION = "default";

async function gw(path, options = {}) {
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
      // Connection status of the WhatsApp session
      const data = await gw(`/api/${SESSION}/status`);
      return res.status(200).json(data);
    }

    if (req.method === 'GET' && action === 'qr') {
      // QR code payload for pairing (returns base64 image / string)
      const data = await gw(`/api/${SESSION}/auth/qr`);
      return res.status(200).json(data);
    }

    if (req.method === 'POST' && action === 'send') {
      const { to, message } = req.body || {};
      if (!to || !message) return res.status(400).json({ error: 'to and message are required' });
      // normalize phone: strip non-digits, ensure country code
      const phone = String(to).replace(/\D/g, '');
      const data = await gw(`/api/${SESSION}/chats/send`, {
        method: 'POST',
        body: JSON.stringify({ jid: `${phone}@s.whatsapp.net`, message }),
      });
      return res.status(200).json(data);
    }

    if (req.method === 'POST' && action === 'notify-booking') {
      // Convenience: notify an owner about a new booking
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
