const MonthlyRecurrence = require("../models/MonthlyRecurrence");
const {
  aggregateWindow,
  calculateComparisonMetrics,
  classifyPatterns,
  getSixMonthWindows,
  parseReferenceDate,
} = require("../utils/simulationAnalytics");

const DATA_THROUGH = "2026-08-21";
const MONTHLY_FIELDS = {
  "Ward Name": 1,
  Category: 1,
  Month: 1,
  "Monthly Complaints": 1,
};
const CLASSIFICATIONS = [
  "newly-active",
  "continued",
  "increased",
  "decreased",
  "unchanged",
  "inactive",
];
const SORT_FIELDS = [
  "absoluteDifference",
  "percentageChange",
  "currentComplaints",
  "previousComplaints",
  "ward",
  "category",
];

function sendValidationError(res, error) {
  return res.status(400).json({ success: false, message: error.message });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePositiveInteger(value, defaultValue, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return defaultValue;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return null;
  return Math.min(parsed, maximum);
}

function sortPatterns(patterns, sortBy, order) {
  const direction = order === "asc" ? 1 : -1;
  return patterns.sort((a, b) => {
    const first = a[sortBy];
    const second = b[sortBy];
    if (
      (first === null || first === undefined) &&
      (second === null || second === undefined)
    ) {
      return 0;
    }
    if (first === null || first === undefined) return 1;
    if (second === null || second === undefined) return -1;
    if (typeof first === "string") {
      return direction * first.localeCompare(second);
    }
    return direction * (first - second);
  });
}

async function getSimulation(req, res) {
  let referenceDate;
  let referenceMonth;
  let windows;
  try {
    ({ referenceDate, referenceMonth } = parseReferenceDate(req.query.referenceDate));
    windows = getSixMonthWindows(referenceMonth);
  } catch (error) {
    return sendValidationError(res, error);
  }

  try {
    const records = await MonthlyRecurrence.find({
      Month: {
        $gte: windows.current.startMonth,
        $lte: windows.current.endMonth,
      },
    })
      .select(MONTHLY_FIELDS)
      .lean();

    const result = aggregateWindow(records, windows.currentMonths);
    const topWards = Object.entries(Object.fromEntries(result.wardTotals))
      .map(([ward, complaints]) => ({ ward, complaints }))
      .sort((a, b) => b.complaints - a.complaints)
      .slice(0, 10);
    const topCategories = Object.entries(Object.fromEntries(result.categoryTotals))
      .map(([category, complaints]) => ({ category, complaints }))
      .sort((a, b) => b.complaints - a.complaints)
      .slice(0, 10);

    return res.status(200).json({
      success: true,
      referenceDate,
      referenceMonth,
      windowStartMonth: windows.current.startMonth,
      windowEndMonth: windows.current.endMonth,
      windowMonths: windows.currentMonths.length,
      dataThrough: DATA_THROUGH,
      simulationType: "Historical monthly aggregation",
      stats: {
        totalComplaints: result.stats.totalComplaints,
        activePatterns: result.stats.activePatterns,
        wardCount: result.stats.wardCount,
        categoryCount: result.stats.categoryCount,
      },
      topWards,
      topCategories,
      monthlyTrend: result.monthlyTrend,
      patterns: result.patternList,
    });
  } catch (error) {
    console.error("Simulation error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate simulation.",
      error: error.message,
    });
  }
}

async function getSimulationComparison(req, res) {
  let referenceDate;
  let referenceMonth;
  let windows;
  try {
    ({ referenceDate, referenceMonth } = parseReferenceDate(req.query.referenceDate));
    windows = getSixMonthWindows(referenceMonth, true);
  } catch (error) {
    return sendValidationError(res, error);
  }

  const page = parsePositiveInteger(req.query.page, 1);
  const limit = parsePositiveInteger(req.query.limit, 20, 100);
  if (!page || !limit) {
    return res.status(400).json({
      success: false,
      message: "Page and limit must be positive integers.",
    });
  }

  const sortBy = req.query.sortBy || "absoluteDifference";
  if (!SORT_FIELDS.includes(sortBy)) {
    return res.status(400).json({
      success: false,
      message: `sortBy must be one of: ${SORT_FIELDS.join(", ")}.`,
    });
  }

  const order = req.query.order || "desc";
  if (!["asc", "desc"].includes(order)) {
    return res.status(400).json({
      success: false,
      message: "order must be 'asc' or 'desc'.",
    });
  }

  const classification = req.query.classification || "";
  if (
    classification &&
    (typeof classification !== "string" ||
      !CLASSIFICATIONS.includes(classification))
  ) {
    return res.status(400).json({
      success: false,
      message: `classification must be one of: ${CLASSIFICATIONS.join(", ")}.`,
    });
  }

  for (const field of ["ward", "category"]) {
    if (req.query[field] !== undefined && typeof req.query[field] !== "string") {
      return res.status(400).json({
        success: false,
        message: `${field} must be a single text value.`,
      });
    }
  }

  try {
    const records = await MonthlyRecurrence.find({
      Month: {
        $gte: windows.previous.startMonth,
        $lte: windows.current.endMonth,
      },
    })
      .select(MONTHLY_FIELDS)
      .lean();

    const previousRecords = records.filter(
      (record) => record.Month <= windows.previous.endMonth
    );
    const currentRecords = records.filter(
      (record) => record.Month >= windows.current.startMonth
    );
    const previous = aggregateWindow(previousRecords, windows.previousMonths);
    const current = aggregateWindow(currentRecords, windows.currentMonths);
    const classified = classifyPatterns(previous, current);
    const counts = classified.counts;
    const comparison = calculateComparisonMetrics(current.stats, previous.stats);

    const escapedWard = req.query.ward
      ? new RegExp(escapeRegex(req.query.ward.trim()), "i")
      : null;
    const escapedCategory = req.query.category
      ? new RegExp(escapeRegex(req.query.category.trim()), "i")
      : null;
    let filteredPatterns = classified.rows.filter((pattern) => {
      if (classification === "continued" && pattern.status !== "continued") {
        return false;
      }
      if (
        classification &&
        classification !== "continued" &&
        pattern.classification !== classification
      ) {
        return false;
      }
      if (escapedWard && !escapedWard.test(pattern.ward)) return false;
      if (escapedCategory && !escapedCategory.test(pattern.category)) return false;
      return true;
    });

    sortPatterns(filteredPatterns, sortBy, order);
    const totalRecords = filteredPatterns.length;
    const totalPages = Math.ceil(totalRecords / limit);
    const patterns = filteredPatterns.slice((page - 1) * limit, page * limit);

    const topIncreases = classified.rows
      .filter((pattern) => pattern.classification === "increased")
      .sort((a, b) => b.absoluteDifference - a.absoluteDifference)
      .slice(0, 10);
    const topDecreases = classified.rows
      .filter((pattern) => pattern.classification === "decreased")
      .sort((a, b) => a.absoluteDifference - b.absoluteDifference)
      .slice(0, 10);

    const monthlyComparison = [
      ...previous.monthlyTrend.map((month) => ({
        month: month.month,
        period: "Previous",
        complaints: month.complaints,
      })),
      ...current.monthlyTrend.map((month) => ({
        month: month.month,
        period: "Current",
        complaints: month.complaints,
      })),
    ];

    return res.status(200).json({
      success: true,
      referenceDate,
      dataThrough: DATA_THROUGH,
      currentWindow: { ...windows.current, windowMonths: 6 },
      previousWindow: { ...windows.previous, windowMonths: 6 },
      current: current.stats,
      previous: previous.stats,
      metrics: comparison,
      patternCounts: counts,
      monthlyComparison,
      topIncreases,
      topDecreases,
      totalRecords,
      currentPage: page,
      totalPages,
      limit,
      patterns,
    });
  } catch (error) {
    console.error("Simulation comparison error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to compare simulation windows.",
      error: error.message,
    });
  }
}

module.exports = { getSimulation, getSimulationComparison };
