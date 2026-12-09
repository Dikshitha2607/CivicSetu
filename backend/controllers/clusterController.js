
const ClusterSummary = require("../models/ClusterSummary");

const getClusters = async (req, res) => {
  try {
    const clusters = await ClusterSummary.find()
      .sort({ Cluster: 1 })
      .lean();

    res.status(200).json({
      success: true,
      count: clusters.length,
      clusters
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch cluster summaries.", error: error.message });
  }
};

module.exports = { getClusters };
