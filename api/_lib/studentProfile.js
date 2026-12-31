import jwt from 'jsonwebtoken';
import { createClient } from '@supabase/supabase-js';

const JWT_SECRET = process.env.JWT_SECRET || 'roomzy-auth-secret-key-2026';

export function getSupabaseAdmin() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return null;
    return createClient(url, key, { auth: { persistSession: false } });
}

export function getAuthUser(req) {
    const header = (req.headers && req.headers.authorization) || '';
    if (!header.startsWith('Bearer ')) return null;
    try {
        return jwt.verify(header.slice(7), JWT_SECRET);
    } catch (_) {
        return null;
    }
}

export async function signDocUrl(sb, path) {
    if (!sb || !path) return null;
    try {
        const { data } = await sb.storage.from('student-kyc').createSignedUrl(path, 300);
        return data && data.signedUrl ? data.signedUrl : null;
    } catch (_) {
        return null;
    }
}

export function calculateProfileCompletion(p) {
    const required = [
        'full_legal_name', 'dob', 'gender', 'phone', 'email', 'permanent_address',
        'city', 'state', 'pincode', 'nationality', 'photo_url',
        'id_type', 'id_number_last4', 'id_front_path', 'id_back_path',
        'college_name', 'course_branch', 'year_of_study', 'enrollment_number',
        'college_address', 'college_id_path',
        'guardian_name', 'guardian_relation', 'guardian_phone',
        'emergency_name', 'emergency_relation', 'emergency_phone'
    ];
    let filled = 0;
    for (const k of required) {
        if (p[k] !== undefined && p[k] !== null && String(p[k]).trim() !== '') filled++;
    }
    if (p.consent_accepted) filled++;
    const total = required.length + 1;
    return Math.round((filled / total) * 100);
}
