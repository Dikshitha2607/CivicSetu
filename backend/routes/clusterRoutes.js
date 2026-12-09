const express = require("express");
const router = express.Router();

const { getClusters } = require("../controllers/clusterController");

router.get("/", getClusters);

module.exports = router;