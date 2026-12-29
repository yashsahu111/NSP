import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { sendOtp, verifyOtp, registerUser, loginUser, getAuthenticatedUser } from './api/_lib/auth.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// ================= AUTH API ROUTES =================

app.post('/api/auth/send-otp', async (req, res) => {
    try {
        const result = await sendOtp(req.body);
        return res.status(result.status).json(result.json);
    } catch (err) {
        console.error('Send OTP error:', err);
        return res.status(500).json({ error: 'Server error while sending OTP.' });
    }
});

app.post('/api/auth/verify-otp', async (req, res) => {
    try {
        const result = await verifyOtp(req.body);
        return res.status(result.status).json(result.json);
    } catch (err) {
        console.error('Verify OTP error:', err);
        return res.status(500).json({ error: 'Server error while verifying OTP.' });
    }
});

app.post('/api/auth/register', async (req, res) => {
    try {
        const result = await registerUser(req.body);
        return res.status(result.status).json(result.json);
    } catch (err) {
        console.error('Register error:', err);
        return res.status(500).json({ error: 'Server error while creating account.' });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const result = await loginUser(req.body);
        return res.status(result.status).json(result.json);
    } catch (err) {
        console.error('Login error:', err);
        return res.status(500).json({ error: 'Server error while signing in.' });
    }
});

app.get('/api/auth/me', async (req, res) => {
    try {
        const result = await getAuthenticatedUser(req.headers.authorization);
        return res.status(result.status).json(result.json);
    } catch (_) {
        return res.status(401).json({ error: 'Invalid or expired session' });
    }
});

app.post('/api/auth/logout', (_req, res) => {
    return res.json({ message: 'Logged out successfully.' });
});

// Serve static frontend files strictly from root (only public frontend assets)
const allowedStaticFiles = new Set(['/index.html', '/style.css', '/script.js', '/logo.png']);
app.get('/', (_req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});
app.use((req, res, next) => {
    if (req.method === 'GET' && allowedStaticFiles.has(req.path)) {
        return res.sendFile(path.join(__dirname, req.path));
    }
    return next();
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`RoomZy server running on http://0.0.0.0:${PORT}`);
});
