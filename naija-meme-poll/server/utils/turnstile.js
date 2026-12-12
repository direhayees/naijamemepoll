// Asks Cloudflare whether the human-check token is real
async function verifyTurnstile(token, ip) {
  if (!token || typeof token !== "string") return false;

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) throw new Error("TURNSTILE_SECRET_KEY is missing");

  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);

  const res = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    { method: "POST", body },
  );
  const data = await res.json().catch(() => ({}));
  return data.success === true;
}

module.exports = { verifyTurnstile };