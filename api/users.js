import { db } from './_db.js';
import { nanoid } from 'nanoid';
import bcrypt from 'bcryptjs';
import { getOpenWaUrl, getOpenWaKey } from './_config.js';

const otps = new Map();

export default async function handler(req, res) {
  await db.read();

  if (req.method === 'POST') {
    const { action } = req.query;

    if (action === 'send-otp') {
      const { phone, email } = req.body;
      if (!phone || !email) return res.status(400).json({ error: 'Phone and email required' });

      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      otps.set(email, { otp, expires: Date.now() + 10 * 60 * 1000 });

      try {
        const gatewayUrl = getOpenWaUrl().replace(/\/$/, '');
        const key = getOpenWaKey();
        
        const response = await fetch(`${gatewayUrl}/api/default/chats/send`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-api-key': key,
            'Authorization': `Bearer ${key}`
          },
          body: JSON.stringify({ 
            jid: `${String(phone).replace(/\D/g, '')}@s.whatsapp.net`, 
            message: `Your RoomZy verification code is: *${otp}*. Valid for 10 minutes.` 
          })
        });

        if (!response.ok) {
          const txt = await response.text();
          return res.status(500).json({ error: `Gateway error: ${txt.slice(0, 100)}` });
        }

        return res.status(200).json({ success: true, message: 'OTP sent to WhatsApp' });
      } catch (e) {
        return res.status(500).json({ error: 'Failed to connect to WhatsApp gateway tunnel' });
      }
    }

    if (action === 'register') {
      const { name, email, password, role, phone, otp } = req.body;
      
      const stored = otps.get(email);
      if (!stored || stored.otp !== otp || Date.now() > stored.expires) {
        return res.status(400).json({ error: 'Invalid or expired OTP verification code' });
      }

      if (db.data.users.find(u => u.email === email))
        return res.status(409).json({ error: 'User exists' });

      const hashed = await bcrypt.hash(password, 10);
      const user = { id: nanoid(), name, email, phone, role, password: hashed, verified: true };
      db.data.users.push(user);
      await db.write();
      otps.delete(email);

      res.status(201).json({ id: user.id, name, email, role });
      return;
    }

    if (action === 'login') {
      const { email, password } = req.body;
      const user = db.data.users.find(u => u.email === email);
      if (!user) return res.status(401).json({ error: 'Invalid credentials' });

      const ok = await bcrypt.compare(password, user.password);
      if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

      const token = nanoid();
      res.status(200).json({ token, user: { id: user.id, name: user.name, email, role: user.role } });
      return;
    }
  }

  res.setHeader('Allow', ['POST']);
  res.status(405).end(`Method ${req.method} Not Allowed`);
}
