export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    // Clear any session cookie with matching attributes
    const secure = process.env.NODE_ENV === 'production';
    res.setHeader('Set-Cookie', 'roomzy_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : ''));

    return res.status(200).json({ message: 'Logged out successfully.' });
}
