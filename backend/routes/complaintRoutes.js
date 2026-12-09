const express = require("express");
const {
  getDailyComplaints,
  getComplaintDetails,
  getComplaintMonthlyHistory,
} = require("../controllers/complaintController");

const router = express.Router();

router.get("/daily", getDailyComplaints);
router.get("/monthly-history", getComplaintMonthlyHistory);
router.get("/:complaintId", getComplaintDetails);

module.exports = router;
