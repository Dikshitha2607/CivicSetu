
const express = require("express");
const router = express.Router();

const {
  getRecurrences,
  getRecurrenceById,
  getWardList,
  getWardRankings,
  getWardAnalysis,
  getCategoryList
} = require("../controllers/recurrenceController");

// Static routes must come before the dynamic ID route
router.get("/wards", getWardList);
router.get("/wards/rankings", getWardRankings);
router.get("/wards/analysis", getWardAnalysis);
router.get("/categories", getCategoryList);
router.get("/", getRecurrences);
router.get("/:id", getRecurrenceById);

module.exports = router;