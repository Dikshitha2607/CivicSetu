
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");

const app = express();

app.use(cors());
app.use(express.json());

// API routes
app.use("/api/recurrences", require("./routes/recurrenceRoutes"));
app.use("/api/clusters", require("./routes/clusterRoutes"));
app.use("/api/dashboard", require("./routes/dashboardRoutes"));
app.use("/api/simulation", require("./routes/simulationRoutes"));
app.use("/api/complaints", require("./routes/complaintRoutes"));

app.get("/", (req, res) => {
  res.send("CivicSetu Backend is running");
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

startServer();
