import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import authRoutes from './auth.js';
import propertiesRoutes from './properties.js';
import usersRoutes from './users.js';
import bookingsRoutes from './bookings.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// Serve static frontend
app.use(express.static(join(__dirname, '../public')));

// API routes
app.use('/api/properties', propertiesRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/bookings', bookingsRoutes);

// Auth routes (consolidated single function)
app.use('/api/auth', authRoutes);

// Fallback: serve index.html for any other route
app.get('*', (req, res) => {
  res.sendFile(join(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`RoomZy running on http://localhost:${PORT}`);
});

export default app;
