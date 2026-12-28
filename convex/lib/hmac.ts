// HMAC-SHA256 signing/verification shared by Convex -> n8n and n8n -> Convex.
// Secret lives only in env vars (Convex env + n8n env/credentials), never in code.
const enc = new TextEncoder();

async function key(secret: string) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
function hex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function signPayload(secret: string, timestamp: string, body: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(`${timestamp}.${body}`));
  return hex(sig);
}
export async function verifyPayload(secret: string, timestamp: string, body: string, signature: string): Promise<boolean> {
  // Reject stale timestamps (replay window: 5 minutes).
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 5 * 60 * 1000) return false;
  const expected = await signPayload(secret, timestamp, body);
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0; // constant-time compare
}
