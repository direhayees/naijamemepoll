const express = require("express");
const Candidate = require("../models/Candidate");

const router = express.Router();

// Read-only. Candidates are loaded with seed.js.
// Sorted by party name so nobody is placed first on purpose.
router.get("/", async (req, res) => {
  const candidates = await Candidate.find().sort({ party: 1 });
  res.json(candidates);
});

module.exports = router;