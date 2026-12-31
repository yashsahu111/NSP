import { getSupabaseAdmin, getAuthUser, signDocUrl, calculateProfileCompletion } from '../_lib/studentProfile.js';

export default async function handler(req, res) {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const sb = getSupabaseAdmin();
    if (!sb) return res.status(500).json({ error: 'Database config error' });

    const action = req.query.action || (req.method === 'GET' || req.method === 'PUT' ? 'profile' : '');

    if (action === 'profile') {
        if (req.method === 'GET') {
            const { data, error } = await sb.from('student_profiles').select('*').eq('user_id', user.id).maybeSingle();
            if (error) return res.status(500).json({ error: error.message });

            if (!data) return res.status(200).json({ profile: null });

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
    }

    if (action === 'upload-doc') {
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

        const { docType, fileBase64, ext } = req.body || {};
        if (!docType || !fileBase64) return res.status(400).json({ error: 'Missing docType or file data' });

        const buffer = Buffer.from(fileBase64.replace(/^data:.*;base64,/, ''), 'base64');
        const filePath = `${user.id}/${docType}_${Date.now()}.${ext || 'jpg'}`;

        const { error: uploadError } = await sb.storage.from('student-kyc').upload(filePath, buffer, {
            contentType: ext === 'pdf' ? 'application/pdf' : 'image/jpeg',
            upsert: true
        });

        if (uploadError) return res.status(500).json({ error: uploadError.message });

        const { data: signed } = await sb.storage.from('student-kyc').createSignedUrl(filePath, 300);

        return res.status(200).json({ path: filePath, signedUrl: signed ? signed.signedUrl : null });
    }

    return res.status(404).json({ error: 'Not found' });
}
