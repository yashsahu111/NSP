import { db } from './_db.js';
import { nanoid } from 'nanoid';

export default async function handler(req, res) {
  await db.read();

  switch (req.method) {
    case 'GET': {
      const { id, category, occupancy, search } = req.query;

      if (id) {
        const pg = db.data.properties.find(p => String(p.id) === String(id));
        if (!pg) return res.status(404).json({ error: 'Not found' });
        return res.status(200).json(pg);
      }

      let list = db.data.properties;
      if (category) list = list.filter(p => p.category === category);
      if (occupancy) list = list.filter(p => p.occupancy === occupancy);
      if (search) {
        const term = search.toLowerCase();
        list = list.filter(p =>
          p.name.toLowerCase().includes(term) ||
          p.location.toLowerCase().includes(term) ||
          p.category.toLowerCase().includes(term)
        );
      }
      res.status(200).json(list);
      break;
    }

    case 'POST': {
      const pg = { id: nanoid(), verified: false, reviews: 0, ...req.body };
      db.data.properties.push(pg);
      await db.write();
      res.status(201).json(pg);
      break;
    }

    case 'PUT': {
      const { id } = req.query;
      const idx = db.data.properties.findIndex(p => String(p.id) === String(id));
      if (idx === -1) return res.status(404).json({ error: 'Not found' });
      db.data.properties[idx] = { ...db.data.properties[idx], ...req.body, id: db.data.properties[idx].id };
      await db.write();
      res.status(200).json(db.data.properties[idx]);
      break;
    }

    case 'DELETE': {
      const { id } = req.query;
      db.data.properties = db.data.properties.filter(p => String(p.id) !== String(id));
      await db.write();
      res.status(204).end();
      break;
    }

    default:
      res.setHeader('Allow', ['GET', 'POST', 'PUT', 'DELETE']);
      res.status(405).end(`Method ${req.method} Not Allowed`);
  }
}
