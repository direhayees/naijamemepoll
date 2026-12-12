const mongoose = require("mongoose");

const candidateSchema = new mongoose.Schema({
  name: { type: String, required: true },
  party: { type: String, default: "" },
  partyLogo: { type: String, default: "" },
  color: { type: String, default: "#2563eb" },
  memeImage: { type: String, default: "" },
});

module.exports = mongoose.model("Candidate", candidateSchema);