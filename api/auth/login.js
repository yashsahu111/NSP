import { loginWithOtp } from "../_lib/auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }
  try {
    const result = await loginWithOtp(req.body);
    return res.status(result.status).json(result.json);
  } catch (err) {
    console.error("Login OTP error:", err);
    return res.status(500).json({ error: "Server error while sending OTP." });
  }
}
