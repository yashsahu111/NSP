import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import propertiesRoutes from './properties.js';
import usersRoutes from './users.js';
import bookingsRoutes from './bookings.js';
import whatsappRoutes from './whatsapp.js';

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
app.use('/api/whatsapp', whatsappRoutes);

// Auth routes (Dynamic import for auth/* handlers)
app.use('/api/auth', async (req, res) => {
    try {
        const action = req.url.split('/')[1]?.split('?')[0];
        if (!action) return res.status(404).json({error: 'No action'});
        const handler = (await import(`./auth/${action}.js`)).default;
        return handler(req, res);
    } catch (e) {
        return res.status(404).json({error: 'Auth route not found'});
    }
});

// Fallback: serve index.html for any other route
app.get('*', (req, res) => {
  res.sendFile(join(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`RoomZy running on http://localhost:${PORT}`);
});

export default app;
