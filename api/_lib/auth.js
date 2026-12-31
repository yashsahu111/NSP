import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const JWT_SECRET = process.env.JWT_SECRET || 'roomzy-auth-secret-key-2026';

// Email transporter (Brevo SMTP via Nodemailer)
const transporter = nodemailer.createTransport({
  host: "smtp-relay.brevo.com",
  port: 587,
  secure: false,
  auth: {
    user: process.env.BREVO_SMTP_USER,
    pass: process.env.BREVO_SMTP_KEY,
  },
});

// In-memory store for OTPs (email -> { otp, expiresAt })
const otpStore = {};

function formatUserRow(row) {
    if (!row) return null;
    return {
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        role: row.role,
        propertyName: row.property_name || '',
        propertyCity: row.property_city || '',
        timestamp: row.created_at
    };
}

async function findUserByEmail(email) {
    const sb = getSupabase();
    if (sb) {
        const { data, error } = await sb
            .from('roomzy_users')
            .select('*')
            .eq('email', email)
            .maybeSingle();
        if (error) throw error;
        return data || null;
    }
    const db = getSqlite();
    return db.prepare('SELECT * FROM users WHERE email = ?').get(email) || null;
}

async function findUserById(id) {
    const sb = getSupabase();
    if (sb) {
        const { data, error } = await sb
            .from('roomzy_users')
            .select('*')
            .eq('id', id)
            .maybeSingle();
        if (error) throw error;
        return data || null;
    }
    const db = getSqlite();
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) || null;
}

async function findUserByPhone(phone) {
    const sb = getSupabase();
    if (sb) {
        const { data, error } = await sb
            .from('roomzy_users')
            .select('*')
            .eq('phone', phone)
            .maybeSingle();
        if (error) throw error;
        return data || null;
    }
    const db = getSqlite();
    return db.prepare('SELECT * FROM users WHERE phone = ?').get(phone) || null;
}

function getSupabase() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (url && key) {
        return createClient(url, key, {
            auth: { persistSession: false, autoRefreshSession: false }
        });
    }
    return null;
}

let sqliteDb = null;

function getSqlite() {
    if (sqliteDb) return sqliteDb;
    const dataDir = path.join(__dirname, '..', '..', 'data');
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbPath = path.join(dataDir, 'roomzy.db');
    sqliteDb = new DatabaseSync(dbPath);
    sqliteDb.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            phone TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('student', 'owner')),
            property_name TEXT DEFAULT '',
            property_city TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS otps (
            email TEXT PRIMARY KEY,
            otp_hash TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
    `);
    return sqliteDb;
}

async function saveOtpRecord(email, otpHash, expiresAt, createdAt) {
    const sb = getSupabase();
    if (sb) {
        const { error } = await sb
            .from('roomzy_otps')
            .upsert(
                { email, otp_hash: otpHash, expires_at: expiresAt, created_at: createdAt },
                { onConflict: 'email' }
            );
        if (error) throw error;
        return;
    }
    const db = getSqlite();
    db.prepare(`
        INSERT INTO otps (email, otp_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(email) DO UPDATE SET
            otp_hash = excluded.otp_hash,
            expires_at = excluded.expires_at,
            created_at = excluded.created_at
    `).run(email, otpHash, expiresAt, createdAt);
}

async function getOtpRecord(email) {
    const sb = getSupabase();
    if (sb) {
        const { data, error } = await sb
            .from('roomzy_otps')
            .select('*')
            .eq('email', email)
            .maybeSingle();
        if (error) throw error;
        return data || null;
    }
    const db = getSqlite();
    return db.prepare('SELECT * FROM otps WHERE email = ?').get(email) || null;
}

async function deleteOtpRecord(email) {
    const sb = getSupabase();
    if (sb) {
        await sb.from('roomzy_otps').delete().eq('email', email);
        return;
    }
    const db = getSqlite();
    db.prepare('DELETE FROM otps WHERE email = ?').run(email);
}

/**
 * Send OTP via Email (Nodemailer + Brevo SMTP)
 * Throws the underlying error so callers can inspect and report it.
 */
async function sendOtpViaEmail(email, otp) {
    const textFallback = `Your RoomZy verification code is ${otp}. It is valid for 5 minutes. If you didn't request this, please ignore this email. © 2026 RoomZy`;
    const htmlTemplate = `
        <div style="font-family: 'Inter', Arial, sans-serif; background-color: #F4F4F6; padding: 40px 20px; color: #374151;">
            <div style="max-width: 480px; margin: 0 auto; background: #ffffff; padding: 32px; border-radius: 16px; border: 1px solid #E5E7EB; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
                <!-- Header -->
                <div style="text-align: center; margin-bottom: 24px; border-bottom: 1px solid #F3F4F6; padding-bottom: 24px;">
                    <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #E86F4B;">RoomZy</h1>
                    <p style="margin: 4px 0 0; font-size: 14px; color: #6B7280;">Find Your Perfect PG</p>
                </div>

                <!-- Body -->
                <h2 style="font-size: 20px; font-weight: 600; color: #1F2937; margin-bottom: 16px;">Verify your email address</h2>
                <p style="font-size: 16px; line-height: 1.5; margin-bottom: 24px;">Enter this 6-digit code to finish creating your RoomZy student account:</p>

                <!-- OTP Box -->
                <div style="font-size: 32px; font-weight: 700; color: #1F2937; margin: 24px 0; padding: 16px; background: #FFF5F2; text-align: center; border: 1px solid #F5C2B4; border-radius: 12px; font-family: monospace; letter-spacing: 8px;">
                    ${otp}
                </div>

                <p style="font-size: 14px; color: #6B7280; margin-bottom: 24px;">This code expires in <strong>5 minutes</strong>.</p>

                <!-- Footer -->
                <div style="border-top: 1px solid #F3F4F6; padding-top: 24px; font-size: 12px; color: #9CA3AF; text-align: center;">
                    <p style="margin: 0 0 8px;">If you didn't request this code, you can safely ignore this email.</p>
                    <p style="margin: 0;">&copy; 2026 RoomZy · Student PG Finder</p>
                </div>
            </div>
        </div>
    `;

    await transporter.sendMail({
        from: `"RoomZy" <${process.env.EMAIL_FROM}>`,
        to: email,
        subject: "Your RoomZy Verification Code",
        text: textFallback,
        html: htmlTemplate,
    });
}

// In-memory store for OTP cooldowns (email -> lastSentAt)
const otpCooldowns = new Map();

async function sendOtp(body) {
    const trimmedEmail = ((body && body.email) || '').trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        return { status: 400, json: { error: 'Enter a valid email address.' } };
    }

    // Check cooldown (60 seconds)
    const lastSent = otpCooldowns.get(trimmedEmail);
    if (lastSent && (Date.now() - lastSent < 60000)) {
        return { status: 429, json: { error: 'Please wait 60 seconds before requesting another OTP.' } };
    }

    // UX safeguard: prevent OTP for already registered accounts
    try {
        const existingByEmail = await findUserByEmail(trimmedEmail);
        if (existingByEmail) {
            return { status: 409, json: { error: 'Account already registered with this email. Please sign in instead.', code: 'ACCOUNT_EXISTS' } };
        }
        const phoneRaw = (body && body.phone) ? String(body.phone).trim() : '';
        if (phoneRaw) {
            const existingByPhone = await findUserByPhone(phoneRaw);
            if (existingByPhone) {
                return { status: 409, json: { error: 'Account already registered with this mobile number. Please sign in instead.', code: 'ACCOUNT_EXISTS' } };
            }
        }
    } catch (_) { /* lookup failure shouldn't block OTP sending */ }

    const otp = String(crypto.randomInt(100000, 1000000)); // 6-digit OTP
    const otpHash = await bcrypt.hash(otp, 8);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString(); // 5-minute expiry

    // Store OTP record keyed by email
    await saveOtpRecord(trimmedEmail, otpHash, expiresAt, now.toISOString());
    otpCooldowns.set(trimmedEmail, Date.now());

    // Send OTP via Email. On failure, log the full error and surface the real message.
    try {
        await sendOtpViaEmail(trimmedEmail, otp);
        return { status: 200, json: { message: `OTP sent to ${trimmedEmail}` } };
    } catch (err) {
        console.error('Email OTP error:', err);
        return { status: 500, json: { error: err.message || 'Failed to send verification email.' } };
    }
}

async function verifyOtpInternal(email, otp) {
    const trimmedEmail = (email || '').trim().toLowerCase();
    const trimmedOtp = String(otp || '').trim();

    if (!trimmedEmail || !trimmedOtp) {
        throw new Error('Email and OTP are required.');
    }

    const record = await getOtpRecord(trimmedEmail);
    if (!record) {
        throw new Error('No OTP found for this email. Click Send OTP first.');
    }

    if (new Date(record.expires_at).getTime() < Date.now()) {
        await deleteOtpRecord(trimmedEmail);
        throw new Error('OTP has expired. Please request a new one.');
    }

    const isValid = await bcrypt.compare(trimmedOtp, record.otp_hash);
    if (!isValid) {
        throw new Error('Invalid OTP! Please check and try again.');
    }

    await deleteOtpRecord(trimmedEmail);
    return true;
}

async function verifyOtp(body) {
    try {
        const { email, otp } = body || {};
        await verifyOtpInternal(email, otp);

        const verificationToken = jwt.sign(
            { purpose: 'email_otp_verified', email: email.trim().toLowerCase() },
            JWT_SECRET,
            { expiresIn: '15m' }
        );

        return {
            status: 200,
            json: {
                message: 'Email address verified successfully!',
                verificationToken
            }
        };
    } catch (err) {
        return { status: 400, json: { error: err.message } };
    }
}

async function registerUser(body) {
    const {
        name,
        email,
        phone,
        password,
        role,
        otp, // User provides OTP directly in registration flow now
        propertyName = '',
        propertyCity = '',
        otpVerificationToken = '' // Keep for backward compatibility or dual-step
    } = body || {};

    const trimmedName = (name || '').trim();
    const normalizedEmail = (email || '').trim().toLowerCase();
    const trimmedPhone = (phone || '').trim();
    const userRole = role === 'owner' ? 'owner' : 'student';

    if (!trimmedName || !normalizedEmail || !trimmedPhone || !password) {
        return { status: 400, json: { error: 'Please fill in all required fields.' } };
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return { status: 400, json: { error: 'Enter a valid email address.' } };
    }

    if (String(password).length < 6) {
        return { status: 400, json: { error: 'Password must contain at least 6 characters.' } };
    }

    // OTP Verification
    if (otp) {
        try {
            await verifyOtpInternal(normalizedEmail, otp);
        } catch (err) {
            return { status: 400, json: { error: err.message } };
        }
    } else if (otpVerificationToken) {
        try {
            const payload = jwt.verify(otpVerificationToken, JWT_SECRET);
            if (payload.purpose !== 'email_otp_verified' || payload.email !== normalizedEmail) {
                return { status: 400, json: { error: 'Email does not match verified OTP.' } };
            }
        } catch (_) {
            return { status: 400, json: { error: 'OTP verification expired or invalid.' } };
        }
    } else {
        return { status: 400, json: { error: 'Please verify your email via OTP.' } };
    }

    if (userRole === 'owner' && (!propertyName.trim() || !propertyCity.trim())) {
        return { status: 400, json: { error: 'Please provide PG / Property Name and PG City.' } };
    }

    const existing = await findUserByEmail(normalizedEmail);
    if (existing) {
        return { status: 409, json: { error: 'Account already registered with this email. Please sign in instead.', code: 'ACCOUNT_EXISTS' } };
    }
    const existingPhone = await findUserByPhone(trimmedPhone);
    if (existingPhone) {
        return { status: 409, json: { error: 'Account already registered with this mobile number. Please sign in instead.', code: 'ACCOUNT_EXISTS' } };
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const createdAt = new Date().toISOString();

    let row;
    try {
        row = await insertUser({
            name: trimmedName,
            email: normalizedEmail,
            phone: trimmedPhone,
            passwordHash,
            role: userRole,
            propertyName: userRole === 'owner' ? propertyName.trim() : '',
            propertyCity: userRole === 'owner' ? propertyCity.trim() : '',
            createdAt
        });
    } catch (err) {
        // Supabase/Postgres unique violation
        if (err && (err.code === '23505' || /duplicate key|unique constraint/i.test(err.message || ''))) {
            return { status: 409, json: { error: 'Account already registered. Please sign in instead.', code: 'ACCOUNT_EXISTS' } };
        }
        throw err;
    }

    const user = formatUserRow(row);
    const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: '7d' }
    );

    return {
        status: 201,
        json: {
            message: 'Registration successful!',
            token,
            user
        }
    };
}

async function insertUser({ name, email, phone, passwordHash, role, propertyName, propertyCity, createdAt }) {
    const sb = getSupabase();
    if (sb) {
        const { data, error } = await sb
            .from('roomzy_users')
            .insert({
                name,
                email,
                phone,
                password_hash: passwordHash,
                role,
                property_name: propertyName,
                property_city: propertyCity,
                created_at: createdAt
            })
            .select('*')
            .single();
        if (error) throw error;
        return data;
    }
    const db = getSqlite();
    const result = db.prepare(`
        INSERT INTO users (name, email, phone, password_hash, role, property_name, property_city, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(name, email, phone, passwordHash, role, propertyName, propertyCity, createdAt);
    return {
        id: Number(result.lastInsertRowid),
        name,
        email,
        phone,
        password_hash: passwordHash,
        role,
        property_name: propertyName,
        property_city: propertyCity,
        created_at: createdAt
    };
}

async function loginUser(body) {
    const { email, password, role } = body || {};
    const normalizedEmail = (email || '').trim().toLowerCase();

    if (!normalizedEmail || !password || !role) {
        return { status: 400, json: { error: 'Email, password, and role are required.' } };
    }

    const row = await findUserByEmail(normalizedEmail);
    if (!row || row.role !== role) {
        return { status: 401, json: { error: 'Invalid email or password!' } };
    }

    const validPassword = await bcrypt.compare(String(password), row.password_hash);
    if (!validPassword) {
        return { status: 401, json: { error: 'Invalid email or password!' } };
    }

    const user = formatUserRow(row);
    const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: '7d' }
    );

    return {
        status: 200,
        json: {
            message: `Welcome back, ${user.name}!`,
            token,
            user
        }
    };
}

async function loginWithOtp(body) {
    const { email, role } = body || {};
    const trimmedEmail = (email || '').trim().toLowerCase();

    if (!trimmedEmail || !role) {
        return { status: 400, json: { error: 'Email and role are required.' } };
    }

    const user = await findUserByEmail(trimmedEmail);
    if (!user || user.role !== role) {
        return { status: 404, json: { error: 'No account found with this email and role.' } };
    }

    // Reuse existing sendOtp logic
    return await sendOtp({ email: trimmedEmail });
}

async function verifyLoginOtp(body) {
    const { email, otp, role } = body || {};

    // Reuse verifyOtp to check correctness and get token
    const verification = await verifyOtp({ email, otp });
    if (verification.status !== 200) return verification;

    const user = await findUserByEmail(email);
    if (!user || user.role !== role) {
        return { status: 404, json: { error: 'Account no longer found or role mismatch.' } };
    }

    const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: '7d' }
    );

    return {
        status: 200,
        json: {
            message: `Welcome back, ${user.name}!`,
            token,
            user: formatUserRow(user)
        }
    };
}

async function getAuthenticatedUser(authHeader) {
    const header = authHeader || '';
    if (!header.startsWith('Bearer ')) {
        return { status: 401, json: { error: 'Unauthorized' } };
    }

    try {
        const token = header.slice(7);
        const payload = jwt.verify(token, JWT_SECRET);
        const row = await findUserById(payload.id);
        if (!row) {
            return { status: 401, json: { error: 'User not found' } };
        }
        return { status: 200, json: { user: formatUserRow(row) } };
    } catch (_) {
        return { status: 401, json: { error: 'Invalid or expired session' } };
    }
}

async function syncOAuthUser(body) {
    const { email, name, avatar_url } = body || {};
    const normalizedEmail = (email || '').trim().toLowerCase();
    if (!normalizedEmail) {
        return { status: 400, json: { error: 'Email is required.' } };
    }

    let user = await findUserByEmail(normalizedEmail);
    if (!user) {
        const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
        const createdAt = new Date().toISOString();
        const row = await insertUser({
            name: name || email.split('@')[0],
            email: normalizedEmail,
            phone: '',
            passwordHash,
            role: 'student',
            propertyName: '',
            propertyCity: '',
            createdAt,
            avatar_url
        });
        user = formatUserRow(row);
    }

    const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: '7d' }
    );

    return {
        status: 200,
        json: { message: 'OAuth user synced.', token, user }
    };
}

export {
    sendOtp,
    verifyOtp,
    registerUser,
    loginUser,
    loginWithOtp,
    verifyLoginOtp,
    getAuthenticatedUser,
    syncOAuthUser
};