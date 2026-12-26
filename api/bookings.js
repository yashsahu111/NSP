import { db } from './_db.js';
import { nanoid } from 'nanoid';

export default async function handler(req, res) {
  await db.read();

  switch (req.method) {
    case 'GET': {
      const { user } = req.query;
      let list = db.data.bookings;
      if (user) list = list.filter(b => b.userEmail === user);
      res.status(200).json(list);
      break;
    }

    case 'POST': {
      const booking = { id: nanoid(), status: 'Confirmed', timestamp: new Date().toISOString(), ...req.body };
      db.data.bookings.push(booking);
      await db.write();
      res.status(201).json(booking);
      break;
    }

    case 'PUT': {
      const { id } = req.query;
      const idx = db.data.bookings.findIndex(b => b.id === id);
      if (idx === -1) return res.status(404).json({ error: 'Not found' });
      db.data.bookings[idx] = { ...db.data.bookings[idx], ...req.body };
      await db.write();
      res.status(200).json(db.data.bookings[idx]);
      break;
    }

    case 'DELETE': {
      const { id } = req.query;
      db.data.bookings = db.data.bookings.filter(b => b.id !== id);
      await db.write();
      res.status(204).end();
      break;
    }

    default:
      res.setHeader('Allow', ['GET', 'POST', 'PUT', 'DELETE']);
      res.status(405).end(`Method ${req.method} Not Allowed`);
  }
}
