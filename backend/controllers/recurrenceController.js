
const Recurrence = require("../models/Recurrence");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Get recurrence records with filters, sorting and pagination
const getRecurrences = async (req, res) => {
  try {
    const {
      ward,
      category,
      cluster,
      page = 1,
      limit = 20,
      sortBy: requestedSortBy,
      order = "desc",
    } = req.query;

    const filters = {};

    if (typeof ward === "string" && ward.trim()) {
      filters["Ward Name"] = {
        $regex: escapeRegex(ward.trim()),
        $options: "i",
      };
    }
    if (typeof category === "string" && category.trim()) {
      filters.Category = {
        $regex: escapeRegex(category.trim()),
        $options: "i",
      };
    }

    if (cluster !== undefined) {
      const clusterNumber = Number(cluster);
      if (!Number.isInteger(clusterNumber) || clusterNumber < 0 || clusterNumber > 3) {
        return res.status(400).json({ message: "Cluster must be an integer between 0 and 3." });
      }
      filters.Cluster = clusterNumber;
    }

    const allowedSortFields = [
      "Total Complaints",
      "Active Ratio",
      "Active Runs",
      "Active Months",
      "Longest Consecutive Months",
      "Maximum Monthly Complaints",
      "Average Complaints per Active Month",
      "Ward Name",
      "Category"
    ];

    const sortBy =
      typeof requestedSortBy === "string" && requestedSortBy.trim()
        ? requestedSortBy
        : "Total Complaints";

    if (!allowedSortFields.includes(sortBy)) {
      return res.status(400).json({ message: "Invalid sort field." });
    }

    if (order !== "asc" && order !== "desc") {
      return res.status(400).json({ message: "Sort order must be 'asc' or 'desc'." });
    }

    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const pageLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const sortOrder = order === "asc" ? 1 : -1;
    const sort = { [sortBy]: sortOrder };
    if (sortBy !== "Ward Name") sort["Ward Name"] = 1;
    if (sortBy !== "Category") sort.Category = 1;

    const [records, totalRecords] = await Promise.all([
      Recurrence.find(filters)
        .sort(sort)
        .skip((currentPage - 1) * pageLimit)
        .limit(pageLimit)
        .lean(),
      Recurrence.countDocuments(filters)
    ]);

    res.status(200).json({
      success: true,
      totalRecords,
      currentPage,
      totalPages: Math.ceil(totalRecords / pageLimit),
      records
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch recurrence records.", error: error.message });
  }
};

// Get one recurrence record by MongoDB ID
const getRecurrenceById = async (req, res) => {
  try {
    const record = await Recurrence.findById(req.params.id).lean();

    if (!record) {
      return res.status(404).json({ success: false, message: "Recurrence record not found." });
    }

    res.status(200).json({ success: true, record });
  } catch (error) {
    res.status(400).json({ success: false, message: "Invalid recurrence ID." });
  }
};


const getWardList = async (req, res) => {
  try {
    const wards = await Recurrence.distinct("Ward Name");
    wards.sort((a, b) => a.localeCompare(b));

    res.status(200).json({
      success: true,
      count: wards.length,
      wards
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch ward list.",
      error: error.message
    });
  }
};

const getWardRankings = async (req, res) => {
  try {
    const wards = await Recurrence.aggregate([
      {
        $group: {
          _id: "$Ward Name",
          patternCount: { $sum: 1 },
          totalComplaints: { $sum: "$Total Complaints" },
          averageActiveRatio: { $avg: "$Active Ratio" },
        },
      },
      {
        $project: {
          _id: 0,
          ward: "$_id",
          patternCount: 1,
          totalComplaints: 1,
          averageActiveRatio: 1,
        },
      },
      { $sort: { ward: 1 } },
    ]);

    res.status(200).json({
      success: true,
      count: wards.length,
      wards,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch ward rankings.",
      error: error.message,
    });
  }
};

const getWardAnalysis = async (req, res) => {
  try {
    const ward = typeof req.query.ward === "string" ? req.query.ward.trim() : "";
    if (!ward) {
      return res.status(400).json({
        success: false,
        message: "A ward name is required.",
      });
    }

    const [analysis] = await Recurrence.aggregate([
      {
        $match: {
          "Ward Name": {
            $regex: `^${escapeRegex(ward)}$`,
            $options: "i",
          },
        },
      },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                patternCount: { $sum: 1 },
                totalComplaints: { $sum: "$Total Complaints" },
                averageActiveRatio: { $avg: "$Active Ratio" },
                categories: { $addToSet: "$Category" },
              },
            },
            {
              $project: {
                _id: 0,
                patternCount: 1,
                totalComplaints: 1,
                averageActiveRatio: 1,
                categoryCount: { $size: "$categories" },
              },
            },
          ],
          clusterDistribution: [
            {
              $group: {
                _id: "$Cluster",
                patternCount: { $sum: 1 },
              },
            },
            {
              $project: {
                _id: 0,
                cluster: "$_id",
                patternCount: 1,
              },
            },
            { $sort: { cluster: 1 } },
          ],
          categories: [
            {
              $group: {
                _id: "$Category",
                patternCount: { $sum: 1 },
                totalComplaints: { $sum: "$Total Complaints" },
              },
            },
            {
              $project: {
                _id: 0,
                category: "$_id",
                patternCount: 1,
                totalComplaints: 1,
              },
            },
            { $sort: { totalComplaints: -1, category: 1 } },
          ],
          records: [{ $sort: { "Total Complaints": -1, Category: 1 } }],
        },
      },
    ]);

    if (!analysis || !analysis.summary.length) {
      return res.status(404).json({
        success: false,
        message: "No recurrence records found for that ward.",
      });
    }

    res.status(200).json({
      success: true,
      ward: analysis.records[0]["Ward Name"],
      summary: analysis.summary[0],
      clusterDistribution: analysis.clusterDistribution,
      categories: analysis.categories,
      records: analysis.records,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch ward analysis.",
      error: error.message,
    });
  }
};

const getCategoryList = async (req, res) => {
  try {
    const categories = await Recurrence.distinct("Category");
    categories.sort((a, b) => a.localeCompare(b));

    res.status(200).json({
      success: true,
      count: categories.length,
      categories
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch category list.",
      error: error.message
    });
  }
};

module.exports = {
  getRecurrences,
  getRecurrenceById,
  getWardList,
  getWardRankings,
  getWardAnalysis,
  getCategoryList
};