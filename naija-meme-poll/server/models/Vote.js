const mongoose = require("mongoose");

const voteSchema = new mongoose.Schema({
  candidateId: { type: mongoose.Schema.Types.ObjectId, ref: "Candidate", required: true },
  state: { type: String, required: true },
  voterKey: { type: String, required: true }, // temporary for now; becomes the hashed phone in Step 6
  createdAt: { type: Date, default: Date.now },
});
voteSchema.index({ voterKey: 1 }, { unique: true });
module.exports = mongoose.model("Vote", voteSchema);