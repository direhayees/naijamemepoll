require("dotenv").config();
const mongoose = require("mongoose");
const Candidate = require("./models/Candidate");
const Vote = require("./models/Vote");

// 18 distinct colors, assigned in alphabetical order of party
const COLORS = [
  "#dc2626", "#ea580c", "#ca8a04", "#16a34a", "#0d9488",
  "#0284c7", "#3730a3", "#9333ea", "#db2777", "#78350f",
];

if (!process.argv.includes("--yes")) {
  console.error(
    "This wipes ALL votes and candidates. Run it as: node seed.js --yes",
  );
  process.exit(1);
}

// Fill this from INEC's official list. Same format for everyone.
const LIST = [
  { name: "Omoyele Sowore", party: "African Action Congress (AAC)", partyLogo: "/logos/aac.png", memeImage: "/memes/aac-sowore.jpg" },
  { name: "Atiku Abubakar", party: "African Democratic Congress (ADC)", partyLogo: "/logos/adc.png", memeImage: "/memes/adc-atiku.jpg" },
  { name: "Bola Tinubu", party: "All Progressives Congress (APC)", partyLogo: "/logos/apc.png", memeImage: "/memes/apc-tinubu.jpg" },
  { name: "Oluseyi Makinde", party: "Allied People's Movement (APM)", partyLogo: "/logos/apm.png", memeImage: "/memes/apm-makinde.jpg" },
  { name: "Chibuzor Okereke", party: "Labour Party (LP)", partyLogo: "/logos/lp.png", memeImage: "/memes/lp-okereke.jpg" },
  { name: "Peter Obi", party: "Nigerian Democratic Congress (NDC)", partyLogo: "/logos/ndc.png", memeImage: "/memes/ndc-obi.jpg" },
  { name: "Okwori Fredrick", party: "National Democratic Party (NDP)", partyLogo: "/logos/ndp.png", memeImage: "/memes/ndp-okwori.jpg" },
  { name: "Esther Okereke", party: "National Redemption Party (NRM)", partyLogo: "/logos/nrm.png", memeImage: "/memes/nrm-okereke.jpg" },
  { name: "Donald Duke", party: "People's Redemption Party (PRP)", partyLogo: "/logos/prp.png", memeImage: "/memes/prp-duke.jpg" },
  { name: "Adewole Adebayo", party: "Social Democratic Party (SDP)", partyLogo: "/logos/sdp.png", memeImage: "/memes/sdp-adebayo.jpg" },
];

async function run() {
  await mongoose.connect(process.env.MONGO_URI);

  // Test data only: this wipes ALL votes and candidates
  await Vote.deleteMany({});
  await Candidate.deleteMany({});

  const sorted = [...LIST].sort((a, b) => a.party.localeCompare(b.party));
  await Candidate.insertMany(
    sorted.map((c, i) => ({ ...c, color: COLORS[i % COLORS.length] }))
  );

  console.log(`Seeded ${sorted.length} candidates`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});