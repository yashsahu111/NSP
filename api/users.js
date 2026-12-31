import { db } from './_db.js';
import { nanoid } from 'nanoid';

export default async function handler(req, res) {
  await db.read();

  if (req.method === 'POST') {
    const { action } = req.query;

    if (action === 'login') {
      const { email, password } = req.body;
      const user = db.data.users.find(u => u.email === email);
      if (!user) return res.status(401).json({ error: 'Invalid credentials' });

      // Note: This relies on legacy bcrypt usage in users.js
      // Will be fully deprecated once all login calls move to api/auth/login.js
      const bcrypt = (await import('bcryptjs')).default;
      const ok = await bcrypt.compare(password, user.password);
      if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

      const token = nanoid();
      res.status(200).json({ token, user: { id: user.id, name: user.name, email, role: user.role } });
      return;
    }
  }

  res.status(405).end(`Method ${req.method} Not Allowed`);
}
