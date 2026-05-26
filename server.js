const express = require("express");
const path = require("path");
const cors = require("cors");

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

let sosRequests = [];

// Routes
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/problem", (req, res) => {
  res.sendFile(path.join(__dirname, "problem.html"));
});

app.get("/solution", (req, res) => {
  res.sendFile(path.join(__dirname, "solution.html"));
});

app.get("/features", (req, res) => {
  res.sendFile(path.join(__dirname, "features.html"));
});

app.get("/contact", (req, res) => {
  res.sendFile(path.join(__dirname, "contact.html"));
});

// SOS API
app.post("/sos", (req, res) => {

  const { user, location, trigger } = req.body;

  if (!user || !location) {
    return res.status(400).json({
      message: "❌ User and location required"
    });
  }

  const alert = {
    id: sosRequests.length + 1,
    user,
    location,
    trigger,
    time: new Date().toISOString()
  };

  sosRequests.push(alert);

  console.log("🚨 SOS Alert:", alert);

  res.json({
    message: "✅ SOS Alert Sent Successfully!",
    alert
  });

});

// Get Alerts
app.get("/sos", (req, res) => {
  res.json(sosRequests);
});

app.listen(PORT, () => {
  console.log(`✅ Server running at http://localhost:${PORT}`);
});