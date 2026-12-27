// Dynamic or fallback configuration for OpenWA URL
export function getOpenWaUrl() {
  return process.env.OPENWA_URL || "https://maiden-platforms-hormone-edges.trycloudflare.com";
}
export function getOpenWaKey() {
  return process.env.OPENWA_KEY || "owa_k1_d096e261369963ef92ce20c3e2da81440589addd8aed3b58573b8aee82862bbd";
}
