
const Recurrence = require("../models/Recurrence");

const getDashboardStats = async (req, res) => {
  try {
    const [totals, clusterDistribution, wardCount, categoryCount] = await Promise.all([
      Recurrence.aggregate([
        {
          $group: {
            _id: null,
            totalPatterns: { $sum: 1 },
            totalComplaints: { $sum: "$Total Complaints" },
            averageActiveRatio: { $avg: "$Active Ratio" }
          }
        }
      ]),
      Recurrence.aggregate([
        {
          $group: {
            _id: "$Cluster",
            count: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ]),
      Recurrence.distinct("Ward Name"),
      Recurrence.distinct("Category")
    ]);

    const stats = totals[0] || {
      totalPatterns: 0,
      totalComplaints: 0,
      averageActiveRatio: 0
    };

    res.status(200).json({
      success: true,
      stats: {
        ...stats,
        wardCount: wardCount.length,
        categoryCount: categoryCount.length,
        clusterDistribution: clusterDistribution.map(item => ({
          cluster: item._id,
          count: item.count
        }))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch dashboard statistics.", error: error.message });
  }
};

module.exports = { getDashboardStats };
