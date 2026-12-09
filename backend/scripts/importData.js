const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const connectDB = require("../config/db");
const Recurrence = require("../models/Recurrence");
const ClusterSummary = require("../models/ClusterSummary");

const DATA_DIR = path.join(
  __dirname,
  "..",
  "..",
  "pipeline",
  "final_model_outputs"
);
const BATCH_SIZE = 500;

const RECURRENCE_REQUIRED_HEADERS = [
  "Ward Name",
  "Category",
  "Total Complaints",
  "Active Months",
  "Observed Span Months",
  "Active Ratio",
  "Active Runs",
  "Longest Consecutive Months",
  "Maximum Monthly Complaints",
  "Average Complaints per Active Month",
  "Cluster",
];
const SUMMARY_REQUIRED_HEADERS = [
  "Cluster",
  "Cluster Size",
  "Percentage",
  "Mean Total Complaints",
  "Median Total Complaints",
  "Mean Active Ratio",
  "Median Active Ratio",
  "Mean Active Runs",
  "Median Active Runs",
];

const CLUSTER_INTERPRETATIONS = {
  0: "Low-volume intermittent activity",
  1: "Very low-volume but consistent activity",
  2: "Moderate-volume frequent/intermittent recurrence",
  3: "High-volume persistent activity",
};

function readCsv(filePath) {
  return new Promise((resolve, reject) => {
    const rows = [];
    let headers = [];
    const parser = csv({
      strict: true,
      mapHeaders: ({ header }) => header.replace(/^\uFEFF/, "").trim(),
    });

    parser.on("headers", (csvHeaders) => {
      headers = csvHeaders;
    });
    parser.on("data", (row) => rows.push(row));
    parser.on("error", reject);
    parser.on("end", () => resolve({ headers, rows }));
    fs.createReadStream(filePath).on("error", reject).pipe(parser);
  });
}

function checkHeaders(headers, requiredHeaders, fileName) {
  const missing = requiredHeaders.filter((header) => !headers.includes(header));
  if (missing.length > 0) {
    throw new Error(
      `${fileName} is missing required columns: ${missing.join(", ")}`
    );
  }
}

function readText(row, field) {
  const value = row[field];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`"${field}" is required.`);
  }
  return value;
}

function readNumber(row, field, options = {}) {
  const rawValue = row[field];
  if (rawValue === undefined || rawValue.trim() === "") {
    if (options.optional) return undefined;
    throw new Error(`"${field}" is required.`);
  }

  const value = Number(rawValue);
  if (!Number.isFinite(value)) {
    throw new Error(`"${field}" must be a finite number.`);
  }
  if (options.integer && !Number.isInteger(value)) {
    throw new Error(`"${field}" must be an integer.`);
  }
  if (options.min !== undefined && value < options.min) {
    throw new Error(`"${field}" must be at least ${options.min}.`);
  }
  if (options.max !== undefined && value > options.max) {
    throw new Error(`"${field}" must be at most ${options.max}.`);
  }
  return value;
}

function recurrenceFromRow(row) {
  return {
    "Ward Name": readText(row, "Ward Name"),
    Category: readText(row, "Category"),
    "Total Complaints": readNumber(row, "Total Complaints", {
      integer: true,
      min: 0,
    }),
    "Active Months": readNumber(row, "Active Months", {
      integer: true,
      min: 0,
    }),
    "Observed Span Months": readNumber(row, "Observed Span Months", {
      integer: true,
      min: 1,
    }),
    "Active Ratio": readNumber(row, "Active Ratio", { min: 0, max: 1 }),
    "Active Runs": readNumber(row, "Active Runs", {
      integer: true,
      min: 0,
    }),
    "Longest Consecutive Months": readNumber(
      row,
      "Longest Consecutive Months",
      { integer: true, min: 0 }
    ),
    "Maximum Monthly Complaints": readNumber(
      row,
      "Maximum Monthly Complaints",
      { integer: true, min: 0 }
    ),
    "Average Complaints per Active Month": readNumber(
      row,
      "Average Complaints per Active Month",
      { min: 0 }
    ),
    "Full Period Active Ratio": readNumber(
      row,
      "Full Period Active Ratio",
      { optional: true, min: 0, max: 1 }
    ),
    Cluster: readNumber(row, "Cluster", {
      integer: true,
      min: 0,
      max: 3,
    }),
  };
}

function summaryFromRow(row) {
  const cluster = readNumber(row, "Cluster", {
    integer: true,
    min: 0,
    max: 3,
  });
  const suppliedInterpretation = row["Cluster Interpretation"];

  return {
    Cluster: cluster,
    "Cluster Size": readNumber(row, "Cluster Size", {
      integer: true,
      min: 1,
    }),
    Percentage: readNumber(row, "Percentage", { min: 0, max: 100 }),
    "Mean Total Complaints": readNumber(row, "Mean Total Complaints", {
      min: 0,
    }),
    "Median Total Complaints": readNumber(row, "Median Total Complaints", {
      min: 0,
    }),
    "Mean Active Ratio": readNumber(row, "Mean Active Ratio", {
      min: 0,
      max: 1,
    }),
    "Median Active Ratio": readNumber(row, "Median Active Ratio", {
      min: 0,
      max: 1,
    }),
    "Mean Active Runs": readNumber(row, "Mean Active Runs", { min: 0 }),
    "Median Active Runs": readNumber(row, "Median Active Runs", { min: 0 }),
    "Cluster Interpretation":
      typeof suppliedInterpretation === "string" &&
      suppliedInterpretation.trim() !== ""
        ? suppliedInterpretation
        : CLUSTER_INTERPRETATIONS[cluster],
  };
}

async function validateAndDeduplicate(rows, Model, convertRow, keyFields, label) {
  const stats = { inserted: 0, skipped: 0, failed: 0 };
  const accepted = new Map();
  const conflicts = new Set();

  for (let index = 0; index < rows.length; index += 1) {
    let document;
    try {
      document = convertRow(rows[index]);
      await new Model(document).validate();
    } catch (error) {
      stats.failed += 1;
      console.error(`${label} CSV row ${index + 2} failed validation: ${error.message}`);
      continue;
    }

    const key = JSON.stringify(keyFields.map((field) => document[field]));
    if (conflicts.has(key)) {
      stats.failed += 1;
      continue;
    }

    if (!accepted.has(key)) {
      accepted.set(key, document);
      continue;
    }

    const previous = accepted.get(key);
    if (JSON.stringify(previous) === JSON.stringify(document)) {
      stats.skipped += 1;
    } else {
      accepted.delete(key);
      conflicts.add(key);
      stats.failed += 2;
      console.error(
        `${label} CSV contains conflicting duplicate key: ${keyFields
          .map((field) => document[field])
          .join(" / ")}. All rows for this key are excluded.`
      );
    }
  }

  return { documents: Array.from(accepted.values()), stats };
}

function resultCount(result, countName, legacyName) {
  if (Number.isFinite(result[countName])) return result[countName];
  if (Number.isFinite(result[legacyName])) return result[legacyName];
  return 0;
}

async function writeBatch(Model, documents, keyFields, label) {
  const operations = documents.map((document) => {
    const filter = {};
    for (const field of keyFields) filter[field] = document[field];

    return {
      updateOne: {
        filter,
        update: { $setOnInsert: document },
        upsert: true,
      },
    };
  });

  try {
    const result = await Model.bulkWrite(operations, { ordered: false });
    return {
      inserted: resultCount(result, "upsertedCount", "nUpserted"),
      skipped: resultCount(result, "matchedCount", "nMatched"),
      failed: 0,
    };
  } catch (error) {
    const result = error.result || {};
    const inserted = resultCount(result, "upsertedCount", "nUpserted");
    const skipped = resultCount(result, "matchedCount", "nMatched");
    const failed = Math.max(0, documents.length - inserted - skipped);
    console.error(`${label} bulk write had errors: ${error.message}`);
    return { inserted, skipped, failed };
  }
}

async function importDocuments(Model, documents, keyFields, label, stats) {
  for (let start = 0; start < documents.length; start += BATCH_SIZE) {
    const batch = documents.slice(start, start + BATCH_SIZE);
    const result = await writeBatch(Model, batch, keyFields, label);
    stats.inserted += result.inserted;
    stats.skipped += result.skipped;
    stats.failed += result.failed;
  }
}

function printCounts(label, stats) {
  console.log(
    `${label}: inserted ${stats.inserted}, skipped ${stats.skipped}, failed ${stats.failed}`
  );
}

async function main() {
  try {
    const recurrencePath = path.join(
      DATA_DIR,
      "clustered_recurrence_results.csv"
    );
    const summaryPath = path.join(DATA_DIR, "cluster_summary.csv");

    const recurrenceCsv = await readCsv(recurrencePath);
    const summaryCsv = await readCsv(summaryPath);
    checkHeaders(
      recurrenceCsv.headers,
      RECURRENCE_REQUIRED_HEADERS,
      "clustered_recurrence_results.csv"
    );
    checkHeaders(
      summaryCsv.headers,
      SUMMARY_REQUIRED_HEADERS,
      "cluster_summary.csv"
    );

    if (!summaryCsv.headers.includes("Cluster Interpretation")) {
      console.warn(
        "cluster_summary.csv has no Cluster Interpretation column; using the project-provided descriptions."
      );
    }

    const recurrenceData = await validateAndDeduplicate(
      recurrenceCsv.rows,
      Recurrence,
      recurrenceFromRow,
      ["Ward Name", "Category"],
      "Recurrence"
    );
    const summaryData = await validateAndDeduplicate(
      summaryCsv.rows,
      ClusterSummary,
      summaryFromRow,
      ["Cluster"],
      "Cluster summary"
    );

    const recurrenceStats = recurrenceData.stats;
    const summaryStats = summaryData.stats;

    await connectDB();
    await Promise.all([Recurrence.init(), ClusterSummary.init()]);

    console.log("\nStarting recurrence data import...");
    await importDocuments(
      Recurrence,
      recurrenceData.documents,
      ["Ward Name", "Category"],
      "Recurrence",
      recurrenceStats
    );
    printCounts("Recurrence records", recurrenceStats);
    if (recurrenceStats.skipped > 0) {
      console.log("Existing Ward-Category records were left unchanged.");
    }

    console.log("\nStarting cluster summary import...");
    await importDocuments(
      ClusterSummary,
      summaryData.documents,
      ["Cluster"],
      "Cluster summary",
      summaryStats
    );
    printCounts("Cluster summaries", summaryStats);

    console.log("\nImport completed.");
    if (recurrenceStats.failed + summaryStats.failed > 0) {
      process.exitCode = 1;
      console.error("Some records failed; review the row and bulk-write errors above.");
    }
  } catch (error) {
    console.error(`Import failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("MongoDB connection closed.");
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  readCsv,
  checkHeaders,
  recurrenceFromRow,
  summaryFromRow,
  validateAndDeduplicate,
};
