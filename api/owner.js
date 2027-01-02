import { getSupabaseAdmin, getAuthUser, signDocUrl } from './_lib/studentProfile.js';

export default async function handler(req, res) {
    const user = getAuthUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const sb = getSupabaseAdmin();
    if (!sb) return res.status(500).json({ error: 'Database config error' });

    const action = req.query.action || (req.method === 'GET' ? 'list' : req.method === 'POST' ? 'create' : '');

    if (action === 'list' && req.method === 'GET') {
        const { data, error } = await sb.from('owner_properties').select('*').eq('owner_id', user.id);
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ properties: data || [] });
    }

    if (action === 'create' && req.method === 'POST') {
        const body = req.body;
        if (!body.property_title || !body.monthly_tariff || !body.kyc_document_path) {
            return res.status(400).json({ error: 'Missing required property details or KYC document.' });
        }

        const propData = {
            ...body,
            owner_id: user.id,
            audit_status: 'Pending Campus Ambassador Inspection',
            updated_at: new Date().toISOString()
        };

        const { data, error } = await sb.from('owner_properties')
            .insert(propData)
            .select('*')
            .single();

        if (error) return res.status(500).json({ error: error.message });

        // Also sync to demo properties json db for immediate public listing if desired
        try {
            const { db } = await import('./_db.js');
            await db.read();
            if (db.data && db.data.properties) {
                db.data.properties.unshift({
                    id: data.id,
                    name: data.property_title,
                    location: data.locality,
                    price: Number(data.monthly_tariff),
                    rating: 4.8,
                    reviews: 1,
                    verified: false,
                    image: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=800',
                    amenities: data.amenities || ['Wi-Fi', 'AC'],
                    category: data.category || 'Boys PG',
                    occupancy: 'Double Sharing'
                });
                await db.write();
            }
        } catch (_) {}

        return res.status(201).json({ property: data, message: 'PG property submitted successfully!' });
    }

    if (action === 'upload-doc') {
        if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

        const { docType, fileBase64, ext } = req.body || {};
        if (!docType || !fileBase64) return res.status(400).json({ error: 'Missing docType or file data' });

        const buffer = Buffer.from(fileBase64.replace(/^data:.*;base64,/, ''), 'base64');
        const filePath = `owners/${user.id}/${docType}_${Date.now()}.${ext || 'jpg'}`;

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
