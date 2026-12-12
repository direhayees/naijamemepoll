require("dotenv").config();

// Never print voters' codes in the logs of a live server
if (
  process.env.NODE_ENV === "production" &&
  process.env.OTP_MODE === "console"
) {
  throw new Error("OTP_MODE=console must not be used in production");
}

const http = require("http");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { Server } = require("socket.io");

const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";

const app = express();

// Hosting services sit behind a proxy; this makes rate limits see real IPs
app.set("trust proxy", 1);

// Middleware first
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

// Routes after
app.use("/api/candidates", require("./routes/candidates"));
app.use("/api/votes", require("./routes/votes"));
app.use("/api/otp", require("./routes/otp"));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: CLIENT_ORIGIN } });
app.set("io", io);

const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB connected");
    server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err.message);
  });