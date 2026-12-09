const express = require("express");
const router = express.Router();
const {
  getSimulation,
  getSimulationComparison
} = require("../controllers/simulationController");

router.get("/compare", getSimulationComparison);
router.get("/", getSimulation);
module.exports = router;