import { getSupabaseAdmin, getAuthUser, signDocUrl, calculateProfileCompletion } from '../_lib/studentProfile.js';

export default async function handler(req, res) {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const sb = getSupabaseAdmin();
    if (!sb) return res.status(500).json({ error: 'Database config error' });

    if (req.method === 'GET') {
        const { data, error } = await sb.from('student_profiles').select('*').eq('user_id', user.id).maybeSingle();
        if (error) return res.status(500).json({ error: error.message });

        if (!data) return res.status(200).json({ profile: null });

        // Sign URLs
        data.photo_signed = await signDocUrl(sb, data.photo_url);
        data.id_front_signed = await signDocUrl(sb, data.id_front_path);
        data.id_back_signed = await signDocUrl(sb, data.id_back_path);
        data.college_id_signed = await signDocUrl(sb, data.college_id_path);

        return res.status(200).json({ profile: data });
    }

    if (req.method === 'PUT') {
        const body = req.body;
        const completion = calculateProfileCompletion(body);
        const profileData = {
            ...body,
            user_id: user.id,
            profile_completion: completion,
            kyc_status: completion >= 100 ? 'submitted' : 'incomplete',
            updated_at: new Date().toISOString()
        };

        const { data, error } = await sb.from('student_profiles')
            .upsert(profileData, { onConflict: 'user_id' })
            .select('*')
            .single();

        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ profile: data });
    }

    res.status(405).json({ error: 'Method not allowed' });
}
