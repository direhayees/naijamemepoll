const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const Vote = require("../models/Vote");
const Candidate = require("../models/Candidate");
const STATES = require("../utils/states");

const router = express.Router();

// Generous on purpose: many Nigerian mobile users share one IP address
const voteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  message: { error: "Too many attempts. Try again later." },
});

// Cast a vote
router.post("/", voteLimiter, async (req, res) => {
  const { candidateId, state } = req.body || {};

  // The voter key comes from the verified token, not from the browser
  let voterKey;
  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    voterKey = jwt.verify(token, process.env.JWT_SECRET).ph;
  } catch {
    return res
      .status(401)
      .json({ error: "Please verify your phone number first" });
  }

  if (!candidateId || !state) {
    return res
      .status(400)
      .json({ error: "candidateId and state are required" });
  }
  if (!STATES.includes(state)) {
    return res.status(400).json({ error: "Invalid state" });
  }
  if (!mongoose.isValidObjectId(candidateId)) {
    return res.status(400).json({ error: "Invalid candidateId" });
  }

  const exists = await Candidate.exists({ _id: candidateId });
  if (!exists) {
    return res.status(404).json({ error: "Candidate not found" });
  }

  try {
    const vote = await Vote.create({ candidateId, state, voterKey });
    req.app.get("io")?.emit("vote:new", { state });
    res.status(201).json({ ok: true, voteId: vote._id });
  } catch (err) {
    // 11000 = MongoDB duplicate key (this phone already voted)
    if (err.code === 11000) {
      return res.status(409).json({ error: "You have already voted" });
    }
    throw err;
  }
});

// Total votes per candidate
router.get("/results", async (req, res) => {
  const results = await Vote.aggregate([
    { $group: { _id: "$candidateId", count: { $sum: 1 } } },
  ]);
  res.json(results);
});

// Votes grouped by state and candidate (for the map)
router.get("/by-state", async (req, res) => {
  const rows = await Vote.aggregate([
    {
      $group: {
        _id: { state: "$state", candidateId: "$candidateId" },
        count: { $sum: 1 },
      },
    },
  ]);
  res.json(
    rows.map((r) => ({
      state: r._id.state,
      candidateId: String(r._id.candidateId),
      count: r.count,
    })),
  );
});

module.exports = router;