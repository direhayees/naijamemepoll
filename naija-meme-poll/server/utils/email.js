const crypto = require("crypto");

// Mainstream providers only, so throwaway-mail sites are not accepted.
// Add more domains here if people need them (for example hotmail.co.uk).
const ALLOWED_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
]);

// Turns a typed address into one standard form, so tricks like
// a.b@gmail.com and ab+1@gmail.com are the same voter as ab@gmail.com
function normalizeEmail(input) {
  const raw = String(input || "").trim().toLowerCase();
  if (raw.length > 254) return null;

  const m = raw.match(/^([a-z0-9._%+-]+)@([a-z0-9.-]+\.[a-z]{2,})$/);
  if (!m) return null;

  let local = m[1];
  let domain = m[2];

  if (domain === "googlemail.com") domain = "gmail.com";
  local = local.split("+")[0];
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  if (!local) return null;

  return `${local}@${domain}`;
}

function isAllowedDomain(email) {
  if (process.env.EMAIL_ALLOW_ANY === "true") return true;
  return ALLOWED_DOMAINS.has(email.split("@")[1]);
}

// Secret-keyed scramble, so stored values can't be reversed without the key
function hmac(value) {
  return crypto
    .createHmac("sha256", process.env.HASH_SECRET)
    .update(value)
    .digest("hex");
}

module.exports = { normalizeEmail, isAllowedDomain, hmac };