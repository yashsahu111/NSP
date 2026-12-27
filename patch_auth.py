import re

with open('api/_lib/auth.js', 'r', encoding='utf-8') as f:
    content = f.read()

new_func = """async function trySendTwilioSms(phone, otp) {
    const gatewayUrl = "https://maiden-platforms-hormone-edges.trycloudflare.com";
    const apiKey = "owa_k1_d096e261369963ef92ce20c3e2da81440589addd8aed3b58573b8aee82862bbd";
    
    const cleanPhone = String(phone).replace(/\\D/g, '');
    const jid = cleanPhone.startsWith('91') ? `${cleanPhone}@s.whatsapp.net` : `91${cleanPhone}@s.whatsapp.net`;

    try {
        const res = await fetch(`${gatewayUrl}/api/default/chats/send`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                jid: jid,
                message: `Your RoomZy verification code is *${otp}*. Valid for 5 minutes.`
            })
        });
        return res.ok;
    } catch (e) {
        console.error('WhatsApp Gateway error:', e);
        return false;
    }
}"""

# Replace trySendTwilioSms
start_idx = content.find("async function trySendTwilioSms")
end_idx = content.find("async function sendOtp")

if start_idx != -1 and end_idx != -1:
    content = content[:start_idx] + new_func + "\n\n" + content[end_idx:]
    with open('api/_lib/auth.js', 'w', encoding='utf-8') as f:
        f.write(content)
    print("Patched successfully via index search!")
else:
    print("Could not find function bounds")
