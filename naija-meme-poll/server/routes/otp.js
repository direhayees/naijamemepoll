const express = require("express");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const Otp = require("../models/Otp");
const Vote = require("../models/Vote");
const { normalizeEmail, isAllowedDomain, hmac } = require("../utils/email");
const { sendEmail } = require("../utils/mailer");
const { verifyTurnstile } = require("../utils/turnstile");

const router = express.Router();

// Generous on purpose: many users share one mobile-network IP
const sendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: { error: "Too many code requests. Try again later." },
});

// Step 1: request a code
router.post("/send", sendLimiter, async (req, res) => {
  const { email: typed, confirmed, captcha } = req.body || {};

  if (confirmed !== true) {
    return res
      .status(400)
      .json({ error: "Please confirm you are 18 or older." });
  }

  // Human check first, so bots are rejected before any other work
  let human = false;
  try {
    human = await verifyTurnstile(captcha, req.ip);
  } catch (err) {
    console.error("Turnstile check failed:", err.message);
    return res
      .status(503)
      .json({ error: "The human check is unavailable. Try again shortly." });
  }
  if (!human) {
    return res
      .status(400)
      .json({ error: "Human check failed. Please try again." });
  }

  const email = normalizeEmail(typed);
  if (!email) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }
  if (!isAllowedDomain(email)) {
    return res.status(400).json({
      error: "Please use a Gmail, Yahoo, Outlook, iCloud or Proton address.",
    });
  }

  const idHash = hmac(email);

  // Don't send a code to someone who already voted
  if (await Vote.exists({ voterKey: idHash })) {
    return res.status(409).json({ error: "This email has already voted." });
  }

  // One code per minute per address
  const existing = await Otp.findOne({ idHash });
  if (existing && existing.expiresAt.getTime() - Date.now() > 4 * 60 * 1000) {
    return res
      .status(429)
      .json({ error: "Please wait a minute before requesting another code." });
  }

  const code = String(crypto.randomInt(100000, 1000000));
  await Otp.deleteMany({ idHash });
  await Otp.create({
    idHash,
    codeHash: hmac(code + idHash),
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
  });

  // Send to the address as typed (a+1@gmail.com still reaches a@gmail.com)
  const to = String(typed).trim().toLowerCase();
  const channel = process.env.OTP_MODE === "email" ? "email" : "console";

  if (channel === "console") {
    console.log(`[DEV OTP] ${to} -> ${code}`);
  } else {
    try {
      await sendEmail(
        to,
        "Your Naija Meme Poll code",
        `Your code is ${code}. It expires in 5 minutes.\n\nIf you did not ask for this, ignore this email.`,
      );
    } catch (err) {
      console.error("Email send failed:", err.message);
      await Otp.deleteMany({ idHash });
      return res
        .status(502)
        .json({ error: "Could not send the email. Please try again." });
    }
  }

  res.json({ sent: true, channel });
});

// Step 2: check the code and return a short-lived token
router.post("/verify", async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const code = String(req.body?.code || "");
  if (!email || !code) {
    return res.status(400).json({ error: "Email and code are required." });
  }

  const idHash = hmac(email);
  const otp = await Otp.findOne({ idHash });
  if (!otp) {
    return res
      .status(400)
      .json({ error: "Code expired. Request a new one." });
  }

  if (otp.attempts >= 5) {
    return res
      .status(429)
      .json({ error: "Too many wrong attempts. Request a new code." });
  }

  if (otp.codeHash !== hmac(code + idHash)) {
    otp.attempts += 1;
    await otp.save();
    return res.status(400).json({ error: "Wrong code." });
  }

  await Otp.deleteMany({ idHash });

  // The claim is still named "ph" so votes.js does not need to change
  const token = jwt.sign({ ph: idHash }, process.env.JWT_SECRET, {
    expiresIn: "10m",
  });
  res.json({ token });
});

module.exports = router;