import { db } from './_db.js';
import { nanoid } from 'nanoid';
import bcrypt from 'bcryptjs';

export default async function handler(req, res) {
  await db.read();

  if (req.method === 'POST') {
    const { action } = req.query; // ?action=register or ?action=login

    if (action === 'register') {
      const { name, email, password, role, phone } = req.body;
      if (db.data.users.find(u => u.email === email))
        return res.status(409).json({ error: 'User exists' });

      const hashed = await bcrypt.hash(password, 10);
      const user = { id: nanoid(), name, email, phone, role, password: hashed };
      db.data.users.push(user);
      await db.write();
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
