import { 
    loginUser, registerUser, sendOtp, verifyOtp, 
    loginWithOtp, verifyLoginOtp, getAuthenticatedUser, 
    syncOAuthUser 
} from './_lib/auth.js';

export default async function handler(req, res) {
  const action = req.query.action || req.body.action;

  if (!action) {
    return res.status(400).json({ error: 'Missing action parameter' });
  }

  try {
    let result;
    switch (action) {
      case 'login':
        result = await loginUser(req.body);
        break;
      case 'register':
        result = await registerUser(req.body);
        break;
      case 'send-otp':
        result = await sendOtp(req.body);
        break;
      case 'verify-otp':
        result = await verifyOtp(req.body);
        break;
      case 'login-verify':
        result = await verifyLoginOtp(req.body);
        break;
      case 'sync-oauth':
        result = await syncOAuthUser(req.body);
        break;
      case 'me':
        result = await getAuthenticatedUser(req.headers.authorization);
        break;
      case 'config':
        return res.status(200).json({
          url: process.env.SUPABASE_URL || '',
          anonKey: process.env.SUPABASE_ANON_KEY || ''
        });
      case 'logout':
        res.setHeader('Set-Cookie', 'roomzy_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
        return res.status(200).json({ message: 'Logged out successfully.' });
      default:
        return res.status(404).json({ error: 'Auth action not found' });
    }
    return res.status(result.status).json(result.json);
  } catch (err) {
    console.error('Auth error:', err);
    return res.status(500).json({ error: 'Server error while processing auth request.' });
  }
}
