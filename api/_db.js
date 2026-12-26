import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';
import { resolve } from 'path';

const file = resolve(process.cwd(), 'db', 'data.json');

export const db = new Low(new JSONFile(file), {
  properties: [],
  users: [],
  bookings: []
});

await db.read();
db.data ??= { properties: [], users: [], bookings: [] };
if (!db.data.properties) db.data.properties = [];
if (!db.data.users) db.data.users = [];
if (!db.data.bookings) db.data.bookings = [];
await db.write();
