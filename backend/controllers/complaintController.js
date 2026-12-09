const zlib = require("zlib");
const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const MonthlyRecurrence = require("../models/MonthlyRecurrence");
const Recurrence = require("../models/Recurrence");
const {
  MIN_RECURRING_COMPLAINTS,
  MIN_RECURRING_ACTIVE_MONTHS,
  classifyRecurrence,
} = require("../utils/recurrenceClassification");

const DATA_FILE = path.resolve(
  __dirname,
  "..",
  "..",
  "data",
  "civicsetu_cleaned_data.csv.gz"
);
const DATA_START = "2021-11-22";
const DATA_THROUGH = "2026-08-21";
const DATA_START_MONTH = DATA_START.slice(0, 7);
const DATA_THROUGH_MONTH = DATA_THROUGH.slice(0, 7);
const MAX_PAGE_SIZE = 100;
const DATE_CACHE_SIZE = 5;
const DEFAULT_ANALYSIS_MONTHS = 6;
const MAX_ANALYSIS_MONTHS = 24;

const dateCache = new Map();
const pendingDateLoads = new Map();
let recurrenceIndexPromise;
let cachedFileModifiedAt;

const RECURRENCE_FIELDS = {
  _id: 0,
  "Ward Name": 1,
  Category: 1,
  "Total Complaints": 1,
  "Active Months": 1,
  "Observed Span Months": 1,
  "Active Ratio": 1,
  "Active Runs": 1,
  "Longest Consecutive Months": 1,
  "Maximum Monthly Complaints": 1,
  "Average Complaints per Active Month": 1,
  "Full Period Active Ratio": 1,
  Cluster: 1,
};

function pairKey(ward, category) {
  return JSON.stringify([ward, category]);
}

function sanitizeComplaint(row) {
  return {
    complaintId: String(row["Complaint ID"] || "").trim(),
    category: String(row.Category || "").trim(),
    subCategory: String(row["Sub Category"] || "").trim(),
    grievanceDate: String(row["Grievance Date"] || "").trim(),
    zoneName: String(row["Zone Name"] || "").trim(),
    wardName: String(row["Ward Name"] || "").trim(),
    grievanceMode: String(row["Grievance Mode"] || "").trim(),
    status: String(row["Grievance Status"] || "").trim(),
  };
}

function incrementCount(counts, key) {
  counts.set(key, (counts.get(key) || 0) + 1);
}

function rememberDate(date, modifiedAt, dateData) {
  dateCache.delete(date);
  dateCache.set(date, { modifiedAt, dateData });

  while (dateCache.size > DATE_CACHE_SIZE) {
    dateCache.delete(dateCache.keys().next().value);
  }
}

async function getDailyRecords(date) {
  const fileStats = await fs.promises.stat(DATA_FILE);
  if (cachedFileModifiedAt !== fileStats.mtimeMs) {
    dateCache.clear();
    cachedFileModifiedAt = fileStats.mtimeMs;
  }

  const cached = dateCache.get(date);
  if (cached && cached.modifiedAt === fileStats.mtimeMs) {
    dateCache.delete(date);
    dateCache.set(date, cached);
    return cached.dateData;
  }

  const loadKey = `${date}:${fileStats.mtimeMs}`;
  if (pendingDateLoads.has(loadKey)) {
    return pendingDateLoads.get(loadKey);
  }

  const loadPromise = new Promise((resolve, reject) => {
    const records = [];
    const monthToDateCounts = new Map();
    const selectedDateCounts = new Map();
    const selectedMonth = date.slice(0, 7);
    const fileStream = fs.createReadStream(DATA_FILE).pipe(zlib.createGunzip());
    const parser = csv();
    let finished = false;

    const fail = (error) => {
      if (!finished) {
        finished = true;
        reject(error);
      }
    };

    fileStream.on("error", fail);
    parser.on("error", fail);
    parser.on("data", (row) => {
      const rowDate = String(row["Grievance Date"] || "").slice(0, 10);
      if (rowDate === date) {
        records.push(sanitizeComplaint(row));
      }
      if (rowDate.slice(0, 7) === selectedMonth && rowDate <= date) {
        const ward = String(row["Ward Name"] || "").trim();
        const category = String(row.Category || "").trim();
        if (ward && category) {
          const key = pairKey(ward, category);
          incrementCount(monthToDateCounts, key);
          if (rowDate === date) incrementCount(selectedDateCounts, key);
        }
      }
    });
    parser.on("end", () => {
      if (finished) return;
      finished = true;
      const dateData = { records, monthToDateCounts, selectedDateCounts };
      rememberDate(date, fileStats.mtimeMs, dateData);
      resolve(dateData);
    });

    fileStream.pipe(parser);
  }).finally(() => {
    pendingDateLoads.delete(loadKey);
  });

  pendingDateLoads.set(loadKey, loadPromise);
  return loadPromise;
}

function getAnalysisWindow(date, months) {
  const endMonth = date.slice(0, 7);
  const requestedStartMonth = addMonths(endMonth, -(months - 1));
  const availableStartMonth =
    requestedStartMonth < DATA_START_MONTH
      ? DATA_START_MONTH
      : requestedStartMonth;
  const windowMonths = [];

  for (
    let month = requestedStartMonth;
    month <= endMonth;
    month = addMonths(month, 1)
  ) {
    windowMonths.push(month);
  }

  return {
    months,
    minComplaints: MIN_RECURRING_COMPLAINTS,
    minActiveMonths: MIN_RECURRING_ACTIVE_MONTHS,
    requestedStartMonth,
    availableStartMonth,
    endMonth,
    availableMonthCount: windowMonths.filter(
      (month) => month >= DATA_START_MONTH
    ).length,
    fullWindowAvailable: requestedStartMonth >= DATA_START_MONTH,
    includesPartialStartMonth: windowMonths.includes(DATA_START_MONTH),
    tooShortForRecurrence: months < MIN_RECURRING_ACTIVE_MONTHS,
    windowMonths,
  };
}

async function getWindowRecurrence(date, months, dateData, requestedPairs) {
  const window = getAnalysisWindow(date, months);
  const endMonth = window.endMonth;
  const priorMonthPairs = [...requestedPairs.values()];
  let priorMonthRecords = [];

  if (priorMonthPairs.length && window.availableStartMonth < endMonth) {
    priorMonthRecords = await MonthlyRecurrence.find({
      Month: { $gte: window.availableStartMonth, $lt: endMonth },
      $or: priorMonthPairs.map(({ ward, category }) => ({
        "Ward Name": ward,
        Category: category,
      })),
    })
      .select({
        _id: 0,
        "Ward Name": 1,
        Category: 1,
        Month: 1,
        "Monthly Complaints": 1,
      })
      .lean();
  }

  const monthlyCountsByPair = new Map();
  for (const record of priorMonthRecords) {
    const key = pairKey(record["Ward Name"], record.Category);
    if (!monthlyCountsByPair.has(key)) {
      monthlyCountsByPair.set(key, new Map());
    }
    monthlyCountsByPair
      .get(key)
      .set(record.Month, record["Monthly Complaints"]);
  }

  const analyses = new Map();
  for (const [key, { ward, category }] of requestedPairs) {
    const monthCounts = monthlyCountsByPair.get(key) || new Map();
    const currentMonthCount = dateData.monthToDateCounts.get(key) || 0;
    monthCounts.set(endMonth, currentMonthCount);

    const totalComplaints = [...monthCounts.values()].reduce(
      (total, count) => total + count,
      0
    );
    const activeMonths = [...monthCounts.values()].filter(
      (count) => count > 0
    ).length;
    const priorComplaints = Math.max(
      0,
      totalComplaints - (dateData.selectedDateCounts.get(key) || 0)
    );
    const {
      classification,
      complaintCountMet,
      activeMonthsMet,
    } = classifyRecurrence(totalComplaints, activeMonths, priorComplaints);
    const monthlyTrend = window.windowMonths.map((month) => {
      if (month < DATA_START_MONTH) {
        return { month, complaints: null, available: false, partial: false };
      }
      return {
        month,
        complaints:
          month === endMonth
            ? currentMonthCount
            : monthlyCountsByPair.get(key)?.get(month) || 0,
        available: true,
        partial: month === DATA_START_MONTH,
      };
    });

    analyses.set(key, {
      ward,
      category,
      classification,
      analysisMonths: months,
      minComplaints: MIN_RECURRING_COMPLAINTS,
      minActiveMonths: MIN_RECURRING_ACTIVE_MONTHS,
      windowStartMonth: window.requestedStartMonth,
      availableStartMonth: window.availableStartMonth,
      windowEndMonth: endMonth,
      availableMonthCount: window.availableMonthCount,
      fullWindowAvailable: window.fullWindowAvailable,
      includesPartialStartMonth: window.includesPartialStartMonth,
      tooShortForRecurrence: window.tooShortForRecurrence,
      totalComplaints,
      activeMonths,
      priorComplaints,
      averageComplaintsPerActiveMonth:
        activeMonths > 0 ? totalComplaints / activeMonths : 0,
      complaintCountMet,
      activeMonthsMet,
      monthlyTrend,
    });
  }

  return { window, analyses };
}

function getRecurrenceIndex() {
  if (!recurrenceIndexPromise) {
    recurrenceIndexPromise = Recurrence.find({}, RECURRENCE_FIELDS)
      .lean()
      .then((records) => {
        return new Map(
          records.map((record) => [
            pairKey(record["Ward Name"], record.Category),
            {
              "Total Complaints": record["Total Complaints"],
              "Active Months": record["Active Months"],
              "Observed Span Months": record["Observed Span Months"],
              "Active Ratio": record["Active Ratio"],
              "Active Runs": record["Active Runs"],
              "Longest Consecutive Months": record["Longest Consecutive Months"],
              "Maximum Monthly Complaints": record["Maximum Monthly Complaints"],
              "Average Complaints per Active Month":
                record["Average Complaints per Active Month"],
              "Full Period Active Ratio":
                record["Full Period Active Ratio"] ?? null,
              Cluster: record.Cluster,
            },
          ])
        );
      })
      .catch((error) => {
        recurrenceIndexPromise = undefined;
        throw error;
      });
  }

  return recurrenceIndexPromise;
}

function isValidDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < DATA_START ||
    value > DATA_THROUGH
  ) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isValidMonth(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(value) ||
    value < DATA_START_MONTH ||
    value > DATA_THROUGH_MONTH
  ) {
    return false;
  }

  return true;
}

function addMonths(month, amount) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber - 1 + amount, 1))
    .toISOString()
    .slice(0, 7);
}

function getAvailableMonths(endMonth) {
  const requestedStartMonth = addMonths(endMonth, -5);
  const startMonth =
    requestedStartMonth < DATA_START_MONTH
      ? DATA_START_MONTH
      : requestedStartMonth;
  const months = [];

  for (let month = startMonth; month <= endMonth; month = addMonths(month, 1)) {
    months.push(month);
  }

  return { requestedStartMonth, startMonth, months };
}

function positiveInteger(value, defaultValue, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return defaultValue;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return null;
  return Math.min(parsed, maximum);
}

function isSingleTextValue(value) {
  return value === undefined || typeof value === "string";
}

function compareText(first, second) {
  return first.localeCompare(second, "en", {
    numeric: true,
    sensitivity: "base",
  });
}

function getStatusCounts(records) {
  const counts = new Map();
  for (const record of records) {
    counts.set(record.status, (counts.get(record.status) || 0) + 1);
  }

  return [...counts.entries()]
    .map(([value, count]) => ({
      value,
      label: value || "Not recorded",
      count,
    }))
    .sort((a, b) => compareText(a.label, b.label));
}

function getStatusSummary(records) {
  const counts = new Map();
  for (const record of records) {
    const status = record.status.trim().toLocaleLowerCase();
    counts.set(status, (counts.get(status) || 0) + 1);
  }

  const resolved = counts.get("closed") || 0;
  const pending = counts.get("registered") || 0;
  const inProgress = counts.get("in progress") || 0;
  return {
    resolved,
    pending,
    inProgress,
    other: records.length - resolved - pending - inProgress,
  };
}

function getDailySummary(records, recurrenceIndex, windowAnalyses) {
  const recurringPairs = new Set();
  let recurringComplaints = 0;
  let complaintsWithFullHistoryProfile = 0;

  for (const record of records) {
    const key = pairKey(record.wardName, record.category);
    if (windowAnalyses.has(key) &&
      windowAnalyses.get(key).classification === "Recurring") {
      recurringComplaints += 1;
      recurringPairs.add(key);
    }
    if (recurrenceIndex.has(key)) complaintsWithFullHistoryProfile += 1;
  }

  return {
    totalComplaints: records.length,
    recurringComplaints,
    recurringPatterns: recurringPairs.size,
    complaintsWithFullHistoryProfile,
  };
}

function sendDateValidationError(res) {
  return res.status(400).json({
    success: false,
    message: `date must be a valid date between ${DATA_START} and ${DATA_THROUGH}.`,
  });
}

async function getDailyComplaints(req, res) {
  const {
    date,
    search,
    ward,
    category,
    status,
    page,
    limit,
    sortBy,
    order,
    months,
  } = req.query;

  if (!isValidDate(date)) return sendDateValidationError(res);
  for (const [field, value] of Object.entries({
    search,
    ward,
    category,
    status,
    sortBy,
    order,
  })) {
    if (!isSingleTextValue(value)) {
      return res.status(400).json({
        success: false,
        message: `${field} must be a single text value.`,
      });
    }
  }

  const currentPage = positiveInteger(page, 1);
  const pageSize = positiveInteger(limit, 20, MAX_PAGE_SIZE);
  const analysisMonths = positiveInteger(months, DEFAULT_ANALYSIS_MONTHS);
  if (
    !currentPage ||
    !pageSize ||
    !analysisMonths ||
    analysisMonths > MAX_ANALYSIS_MONTHS
  ) {
    return res.status(400).json({
      success: false,
      message: `page and limit must be positive integers; months must be an integer from 1 to ${MAX_ANALYSIS_MONTHS}.`,
    });
  }

  const selectedSort = sortBy || "complaintId";
  if (!["complaintId", "date"].includes(selectedSort)) {
    return res.status(400).json({
      success: false,
      message: "sortBy must be 'complaintId' or 'date'.",
    });
  }

  const selectedOrder = order || "asc";
  if (!["asc", "desc"].includes(selectedOrder)) {
    return res.status(400).json({
      success: false,
      message: "order must be 'asc' or 'desc'.",
    });
  }

  try {
    const [dateData, recurrenceIndex] = await Promise.all([
      getDailyRecords(date),
      getRecurrenceIndex(),
    ]);
    
    const records = dateData.records;
    const requestedPairs = new Map();
    for (const record of records) {
      if (record.wardName && record.category) {
        const key = pairKey(record.wardName, record.category);
        requestedPairs.set(key, {
          ward: record.wardName,
          category: record.category,
        });
      }
    }
    const { window, analyses } = await getWindowRecurrence(
      date,
      analysisMonths,
      dateData,
      requestedPairs
    );
    const normalizedSearch = (search || "").trim().toLocaleLowerCase();
    const normalizedWard = (ward || "").trim().toLocaleLowerCase();
    const normalizedCategory = (category || "").trim().toLocaleLowerCase();
    const normalizedStatus = (status || "").trim().toLocaleLowerCase();

    const filteredRecords = records.filter((record) => {
      if (normalizedSearch) {
        const searchableText = [
          record.complaintId,
          record.category,
          record.subCategory,
          record.wardName,
          record.zoneName,
        ]
          .join(" ")
          .toLocaleLowerCase();
        if (!searchableText.includes(normalizedSearch)) return false;
      }

      if (
        normalizedWard &&
        !record.wardName.toLocaleLowerCase().includes(normalizedWard)
      ) {
        return false;
      }
      if (
        normalizedCategory &&
        record.category.toLocaleLowerCase() !== normalizedCategory
      ) {
        return false;
      }
      if (normalizedStatus === "__not_recorded__") {
        if (record.status) return false;
      } else if (
        normalizedStatus &&
        record.status.toLocaleLowerCase() !== normalizedStatus
      ) {
        return false;
      }
      return true;
    });

    const direction = selectedOrder === "asc" ? 1 : -1;
    filteredRecords.sort((first, second) => {
      const firstValue =
        selectedSort === "date" ? first.grievanceDate : first.complaintId;
      const secondValue =
        selectedSort === "date" ? second.grievanceDate : second.complaintId;
      const primary = compareText(firstValue, secondValue);
      if (primary) return direction * primary;

      const wardComparison = compareText(first.wardName, second.wardName);
      if (wardComparison) return wardComparison;
      return compareText(first.category, second.category);
    });

    const totalRecords = filteredRecords.length;
    const totalPages = Math.ceil(totalRecords / pageSize);
    const pageRecords = filteredRecords.slice(
      (currentPage - 1) * pageSize,
      currentPage * pageSize
    );

    return res.status(200).json({
      success: true,
      date,
      dataStart: DATA_START,
      dataThrough: DATA_THROUGH,
      currentPage,
      limit: pageSize,
      totalRecords,
      totalPages,
      analysisPeriod: window,
      summary: getDailySummary(records, recurrenceIndex, analyses),
      statusSummary: getStatusSummary(records),
      statusCounts: getStatusCounts(records),
      categories: [...new Set(records.map((record) => record.category).filter(Boolean))].sort(
        compareText
      ),
      wards: [...new Set(records.map((record) => record.wardName).filter(Boolean))].sort(
        compareText
      ),
      records: pageRecords.map((record) => ({
        ...record,
        recurrenceAnalysis: analyses.get(
          pairKey(record.wardName, record.category)
        ) || null,
        hasRecurringPattern: recurrenceIndex.has(
          pairKey(record.wardName, record.category)
        ),
      })),
    });
  } catch (error) {
    console.error("Daily complaints error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch historical complaints.",
      error: error.message,
    });
  }
}

async function getComplaintDetails(req, res) {
  const { date, months } = req.query;
  if (!isValidDate(date)) return sendDateValidationError(res);
  const analysisMonths = positiveInteger(months, DEFAULT_ANALYSIS_MONTHS);
  if (!analysisMonths || analysisMonths > MAX_ANALYSIS_MONTHS) {
    return res.status(400).json({
      success: false,
      message: `months must be an integer from 1 to ${MAX_ANALYSIS_MONTHS}.`,
    });
  }

  try {
    const [dateData, recurrenceIndex] = await Promise.all([
      getDailyRecords(date),
      getRecurrenceIndex(),
    ]);
    const complaint = dateData.records.find(
      (record) => record.complaintId === req.params.complaintId
    );

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found for the selected date.",
      });
    }

    const recurrence = recurrenceIndex.get(
      pairKey(complaint.wardName, complaint.category)
    );
    const requestedPairs = new Map();
    if (complaint.wardName && complaint.category) {
      requestedPairs.set(pairKey(complaint.wardName, complaint.category), {
        ward: complaint.wardName,
        category: complaint.category,
      });
    }
    const { window, analyses } = await getWindowRecurrence(
      date,
      analysisMonths,
      dateData,
      requestedPairs
    );
    return res.status(200).json({
      success: true,
      analysisPeriod: window,
      complaint: {
        ...complaint,
        hasRecurringPattern: Boolean(recurrence),
      },
      recurrence: recurrence || null,
      recurrenceAnalysis:
        analyses.get(pairKey(complaint.wardName, complaint.category)) || null,
    });
  } catch (error) {
    console.error("Complaint details error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch complaint details.",
      error: error.message,
    });
  }
}

async function getComplaintMonthlyHistory(req, res) {
  const { ward, category, month } = req.query;
  if (
    !isSingleTextValue(ward) ||
    !isSingleTextValue(category) ||
    !isSingleTextValue(month) ||
    !ward?.trim() ||
    !category?.trim()
  ) {
    return res.status(400).json({
      success: false,
      message: "Exact ward, category, and month values are required.",
    });
  }
  if (!isValidMonth(month)) {
    return res.status(400).json({
      success: false,
      message: `month must be between ${DATA_START_MONTH} and ${DATA_THROUGH_MONTH}.`,
    });
  }

  try {
    const recurrenceIndex = await getRecurrenceIndex();
    if (!recurrenceIndex.has(pairKey(ward, category))) {
      return res.status(404).json({
        success: false,
        message: "No recurrence profile exists for this exact Ward–Category pair.",
      });
    }

    const { requestedStartMonth, startMonth, months } =
      getAvailableMonths(month);
    const records = await MonthlyRecurrence.find({
      "Ward Name": ward,
      Category: category,
      Month: { $gte: startMonth, $lte: month },
    })
      .select({
        _id: 0,
        Month: 1,
        "Monthly Complaints": 1,
      })
      .sort({ Month: 1 })
      .lean();

    const complaintsByMonth = new Map(
      records.map((record) => [record.Month, record["Monthly Complaints"]])
    );

    return res.status(200).json({
      success: true,
      ward,
      category,
      selectedMonth: month,
      requestedWindowStartMonth: requestedStartMonth,
      windowStartMonth: startMonth,
      windowEndMonth: month,
      windowMonths: months.length,
      fullWindowAvailable: months.length === 6,
      monthlyTrend: months.map((currentMonth) => ({
        month: currentMonth,
        complaints: complaintsByMonth.get(currentMonth) || 0,
      })),
    });
  } catch (error) {
    console.error("Complaint monthly history error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch monthly complaint history.",
      error: error.message,
    });
  }
}

module.exports = {
  getDailyComplaints,
  getComplaintDetails,
  getComplaintMonthlyHistory,
};
