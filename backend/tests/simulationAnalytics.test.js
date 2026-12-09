const test = require("node:test");
const assert = require("node:assert/strict");
const {
  aggregateWindow,
  calculateChange,
  calculateComparisonMetrics,
  classifyPatterns,
  getSixMonthWindows,
  parseReferenceDate,
} = require("../utils/simulationAnalytics");

test("six-month windows match calendar boundaries and do not overlap", () => {
  const cases = [
    ["2026-08-21", "2026-03", "2026-08", "2025-09", "2026-02"],
    ["2026-06-15", "2026-01", "2026-06", "2025-07", "2025-12"],
    ["2025-12-31", "2025-07", "2025-12", "2025-01", "2025-06"],
    ["2025-06-10", "2025-01", "2025-06", "2024-07", "2024-12"],
    ["2024-01-15", "2023-08", "2024-01", "2023-02", "2023-07"],
  ];

  for (const [date, currentStart, currentEnd, previousStart, previousEnd] of cases) {
    const { referenceMonth } = parseReferenceDate(date);
    const windows = getSixMonthWindows(referenceMonth, true);
    assert.deepEqual(windows.current, {
      startMonth: currentStart,
      endMonth: currentEnd,
    });
    assert.deepEqual(windows.previous, {
      startMonth: previousStart,
      endMonth: previousEnd,
    });
    assert.equal(windows.currentMonths.length, 6);
    assert.equal(windows.previousMonths.length, 6);
    assert.equal(windows.previous.endMonth < windows.current.startMonth, true);
  }
});

test("reference dates are rejected outside available data coverage", () => {
  assert.throws(() => parseReferenceDate("2026-08-22"), /available only through/);
  assert.throws(() => parseReferenceDate("2024-02-30"), /Invalid reference date/);
  assert.throws(
    () => getSixMonthWindows("2022-03", true),
    /requires a reference month of 2022-10 or later/
  );
  assert.throws(
    () => getSixMonthWindows("2022-03"),
    /complete six-month window requires a reference month of 2022-04 or later/
  );
});

test("window aggregation computes totals and recurrence runs from monthly rows", () => {
  const rows = [
    { "Ward Name": "Ward A", Category: "Roads", Month: "2026-03", "Monthly Complaints": 2 },
    { "Ward Name": "Ward A", Category: "Roads", Month: "2026-04", "Monthly Complaints": 3 },
    { "Ward Name": "Ward A", Category: "Roads", Month: "2026-06", "Monthly Complaints": 4 },
    { "Ward Name": "Ward B", Category: "Drainage", Month: "2026-04", "Monthly Complaints": 5 },
  ];
  const months = [
    "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08",
  ];
  const result = aggregateWindow(rows, months);
  const wardA = result.patternList.find((pattern) => pattern.ward === "Ward A");

  assert.equal(result.stats.totalComplaints, 14);
  assert.equal(result.stats.activePatterns, 2);
  assert.equal(result.stats.wardCount, 2);
  assert.equal(result.stats.categoryCount, 2);
  assert.equal(wardA.activeMonths, 3);
  assert.equal(wardA.activeRuns, 2);
  assert.equal(wardA.longestConsecutiveMonths, 2);
  assert.equal(wardA.averageComplaintsPerActiveMonth, 3);
  assert.deepEqual(result.monthlyTrend.map((month) => month.complaints), [2, 8, 0, 4, 0, 0]);
  assert.equal(result.monthlyTrend.reduce((sum, month) => sum + month.complaints, 0), 14);
});

test("patterns are classified by exact Ward-Category and count changes safely", () => {
  const previous = aggregateWindow(
    [
      { "Ward Name": "Ward A", Category: "Roads", Month: "2025-09", "Monthly Complaints": 4 },
      { "Ward Name": "Ward A", Category: "Water", Month: "2025-09", "Monthly Complaints": 8 },
      { "Ward Name": "Ward B", Category: "Roads", Month: "2025-09", "Monthly Complaints": 6 },
      { "Ward Name": "Ward C", Category: "Roads", Month: "2025-09", "Monthly Complaints": 3 },
      { "Ward Name": "Ward E", Category: "Roads", Month: "2025-09", "Monthly Complaints": 5 },
    ],
    ["2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02"]
  );
  const current = aggregateWindow(
    [
      { "Ward Name": "Ward A", Category: "Roads", Month: "2026-03", "Monthly Complaints": 9 },
      { "Ward Name": "Ward A", Category: "Water", Month: "2026-03", "Monthly Complaints": 2 },
      { "Ward Name": "Ward D", Category: "Roads", Month: "2026-03", "Monthly Complaints": 5 },
      { "Ward Name": "Ward E", Category: "Roads", Month: "2026-03", "Monthly Complaints": 5 },
    ],
    ["2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08"]
  );
  const result = classifyPatterns(previous, current);
  const find = (ward, category) =>
    result.rows.find((row) => row.ward === ward && row.category === category);

  assert.equal(find("Ward A", "Roads").classification, "increased");
  assert.equal(find("Ward A", "Roads").absoluteDifference, 5);
  assert.equal(find("Ward A", "Roads").percentageChange, 125);
  assert.equal(find("Ward A", "Water").classification, "decreased");
  assert.equal(find("Ward B", "Roads").classification, "inactive");
  assert.equal(find("Ward C", "Roads").classification, "inactive");
  assert.equal(find("Ward D", "Roads").classification, "newly-active");
  assert.equal(find("Ward D", "Roads").percentageChange, null);
  assert.equal(find("Ward E", "Roads").classification, "unchanged");
  assert.deepEqual(result.counts, {
    newlyActive: 1,
    continued: 3,
    inactive: 2,
    increased: 1,
    decreased: 1,
    unchanged: 1,
  });
});

test("unchanged patterns and zero denominators never produce invalid numbers", () => {
  assert.equal(calculateChange(0, 0).changeLabel, "No previous activity");
  assert.equal(calculateChange(3, 0).changeLabel, "New activity");
  assert.equal(calculateChange(3, 0).percentageChange, null);

  const metrics = calculateComparisonMetrics(
    {
      totalComplaints: 0,
      activePatterns: 0,
      wardCount: 0,
      categoryCount: 0,
      averageComplaintsPerPattern: 0,
      averageActiveMonthsPerPattern: 0,
    },
    {
      totalComplaints: 0,
      activePatterns: 0,
      wardCount: 0,
      categoryCount: 0,
      averageComplaintsPerPattern: 0,
      averageActiveMonthsPerPattern: 0,
    }
  );
  for (const metric of Object.values(metrics)) {
    assert.equal(Number.isFinite(metric.absoluteDifference), true);
    assert.equal(metric.percentageChange, null);
  }
});
