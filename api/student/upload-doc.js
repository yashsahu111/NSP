import { getSupabaseAdmin, getAuthUser } from '../_lib/studentProfile.js';

export default async function handler(req, res) {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const sb = getSupabaseAdmin();
    if (!sb) return res.status(500).json({ error: 'Database config error' });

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
