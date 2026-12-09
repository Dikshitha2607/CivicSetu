const DATA_START = "2021-11";
const DATA_END_DATE = "2026-08-21";
const WINDOW_MONTHS = 6;

function monthDate(month) {
  return new Date(`${month}-01T00:00:00.000Z`);
}

function addMonths(month, amount) {
  const date = monthDate(month);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return date.toISOString().slice(0, 7);
}

function listMonths(startMonth, endMonth) {
  const months = [];
  for (let month = startMonth; month <= endMonth; month = addMonths(month, 1)) {
    months.push(month);
  }
  return months;
}

function parseReferenceDate(referenceDate) {
  if (
    typeof referenceDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(referenceDate)
  ) {
    throw new Error("Provide a valid referenceDate in YYYY-MM-DD format.");
  }

  const parsedDate = new Date(`${referenceDate}T00:00:00.000Z`);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== referenceDate
  ) {
    throw new Error("Invalid reference date.");
  }
  if (referenceDate > DATA_END_DATE) {
    throw new Error(
      "Data is available only through 21 August 2026. Choose an earlier reference date."
    );
  }

  return { referenceDate, referenceMonth: referenceDate.slice(0, 7) };
}

function getSixMonthWindows(referenceMonth, includePrevious = false) {
  const currentEndMonth = referenceMonth;
  const currentStartMonth = addMonths(currentEndMonth, -(WINDOW_MONTHS - 1));
  const previousEndMonth = addMonths(currentStartMonth, -1);
  const previousStartMonth = addMonths(previousEndMonth, -(WINDOW_MONTHS - 1));
  const requiredStart = includePrevious ? previousStartMonth : currentStartMonth;

  if (requiredStart < DATA_START) {
    const earliestMonth = includePrevious
      ? addMonths(DATA_START, WINDOW_MONTHS * 2 - 1)
      : addMonths(DATA_START, WINDOW_MONTHS - 1);
    throw new Error(
      includePrevious
        ? `A complete current and previous six-month comparison requires a reference month of ${earliestMonth} or later.`
        : `A complete six-month window requires a reference month of ${addMonths(
            DATA_START,
            WINDOW_MONTHS - 1
          )} or later.`
    );
  }

  return {
    current: { startMonth: currentStartMonth, endMonth: currentEndMonth },
    previous: includePrevious
      ? { startMonth: previousStartMonth, endMonth: previousEndMonth }
      : undefined,
    currentMonths: listMonths(currentStartMonth, currentEndMonth),
    previousMonths: includePrevious
      ? listMonths(previousStartMonth, previousEndMonth)
      : undefined,
  };
}

function aggregateWindow(records, months) {
  const monthlyTotals = new Map(months.map((month) => [month, 0]));
  const patterns = new Map();
  const wardTotals = new Map();
  const categoryTotals = new Map();

  for (const record of records) {
    const ward = record["Ward Name"];
    const category = record.Category;
    const month = record.Month;
    const complaints = Number(record["Monthly Complaints"]);
    const key = JSON.stringify([ward, category]);

    if (!patterns.has(key)) {
      patterns.set(key, {
        ward,
        category,
        totalComplaints: 0,
        activeMonths: new Map(),
        activeRuns: 0,
        longestConsecutiveMonths: 0,
        maximumMonthlyComplaints: 0,
      });
    }

    const pattern = patterns.get(key);
    pattern.totalComplaints += complaints;
    pattern.activeMonths.set(month, complaints);
    pattern.maximumMonthlyComplaints = Math.max(
      pattern.maximumMonthlyComplaints,
      complaints
    );
    monthlyTotals.set(month, (monthlyTotals.get(month) || 0) + complaints);
    wardTotals.set(ward, (wardTotals.get(ward) || 0) + complaints);
    categoryTotals.set(category, (categoryTotals.get(category) || 0) + complaints);
  }

  const patternList = Array.from(patterns.values(), (pattern) => {
    const activeMonthNames = Array.from(pattern.activeMonths.keys()).sort();
    let activeRuns = 0;
    let currentRun = 0;
    let longestConsecutiveMonths = 0;
    let previousMonth = null;

    for (const month of activeMonthNames) {
      if (previousMonth && addMonths(previousMonth, 1) === month) {
        currentRun += 1;
      } else {
        activeRuns += 1;
        currentRun = 1;
      }
      longestConsecutiveMonths = Math.max(longestConsecutiveMonths, currentRun);
      previousMonth = month;
    }

    const activeMonths = activeMonthNames.length;
    return {
      ward: pattern.ward,
      category: pattern.category,
      totalComplaints: pattern.totalComplaints,
      activeMonths,
      activeRuns,
      longestConsecutiveMonths,
      maximumMonthlyComplaints: pattern.maximumMonthlyComplaints,
      averageComplaintsPerActiveMonth:
        activeMonths === 0 ? 0 : pattern.totalComplaints / activeMonths,
    };
  });

  const totalComplaints = patternList.reduce(
    (total, pattern) => total + pattern.totalComplaints,
    0
  );
  const patternCount = patternList.length;
  const activeMonthCount = patternList.reduce(
    (total, pattern) => total + pattern.activeMonths,
    0
  );

  return {
    stats: {
      totalComplaints,
      activePatterns: patternCount,
      wardCount: wardTotals.size,
      categoryCount: categoryTotals.size,
      averageComplaintsPerPattern:
        patternCount === 0 ? 0 : totalComplaints / patternCount,
      averageActiveMonthsPerPattern:
        patternCount === 0 ? 0 : activeMonthCount / patternCount,
    },
    patterns: new Map(
      patternList.map((pattern) => [
        JSON.stringify([pattern.ward, pattern.category]),
        pattern,
      ])
    ),
    patternList,
    monthlyTrend: months.map((month) => ({
      month,
      complaints: monthlyTotals.get(month) || 0,
    })),
    wardTotals,
    categoryTotals,
  };
}

function calculateChange(current, previous) {
  const absoluteDifference = current - previous;
  let percentageChange = null;
  let changeLabel = "No previous activity";

  if (previous !== 0) {
    percentageChange = (absoluteDifference / previous) * 100;
    changeLabel = `${percentageChange > 0 ? "+" : ""}${percentageChange.toFixed(1)}%`;
  } else if (current > 0) {
    changeLabel = "New activity";
  }

  return { current, previous, absoluteDifference, percentageChange, changeLabel };
}

function classifyPatterns(previousPatterns, currentPatterns) {
  const allKeys = new Set([
    ...previousPatterns.patterns.keys(),
    ...currentPatterns.patterns.keys(),
  ]);
  const rows = [];
  const counts = {
    newlyActive: 0,
    continued: 0,
    inactive: 0,
    increased: 0,
    decreased: 0,
    unchanged: 0,
  };

  for (const key of allKeys) {
    const previous = previousPatterns.patterns.get(key);
    const current = currentPatterns.patterns.get(key);
    const previousComplaints = previous?.totalComplaints || 0;
    const currentComplaints = current?.totalComplaints || 0;
    let classification;
    let status;

    if (!previous) {
      classification = "newly-active";
      status = "newly-active";
      counts.newlyActive += 1;
    } else if (!current) {
      classification = "inactive";
      status = "inactive";
      counts.inactive += 1;
    } else {
      status = "continued";
      counts.continued += 1;
      if (currentComplaints > previousComplaints) {
        classification = "increased";
        counts.increased += 1;
      } else if (currentComplaints < previousComplaints) {
        classification = "decreased";
        counts.decreased += 1;
      } else {
        classification = "unchanged";
        counts.unchanged += 1;
      }
    }

    const change = calculateChange(currentComplaints, previousComplaints);
    rows.push({
      ward: current?.ward || previous.ward,
      category: current?.category || previous.category,
      previousComplaints,
      currentComplaints,
      previousActiveMonths: previous?.activeMonths || 0,
      currentActiveMonths: current?.activeMonths || 0,
      previousActiveRuns: previous?.activeRuns || 0,
      currentActiveRuns: current?.activeRuns || 0,
      previousLongestConsecutiveMonths:
        previous?.longestConsecutiveMonths || 0,
      currentLongestConsecutiveMonths:
        current?.longestConsecutiveMonths || 0,
      previousAverageComplaintsPerActiveMonth:
        previous?.averageComplaintsPerActiveMonth || 0,
      currentAverageComplaintsPerActiveMonth:
        current?.averageComplaintsPerActiveMonth || 0,
      absoluteDifference: change.absoluteDifference,
      percentageChange: change.percentageChange,
      changeLabel: change.changeLabel,
      status,
      classification,
    });
  }

  return { rows, counts };
}

function calculateComparisonMetrics(currentStats, previousStats) {
  const definitions = [
    ["totalComplaints", "Total complaints"],
    ["activePatterns", "Active Ward–Category patterns"],
    ["wardCount", "Wards covered"],
    ["categoryCount", "Categories covered"],
    ["averageComplaintsPerPattern", "Average complaints per pattern"],
    ["averageActiveMonthsPerPattern", "Average active months per pattern"],
  ];

  return Object.fromEntries(
    definitions.map(([key, label]) => [
      key,
      { label, ...calculateChange(currentStats[key], previousStats[key]) },
    ])
  );
}

module.exports = {
  DATA_START,
  DATA_END_DATE,
  WINDOW_MONTHS,
  addMonths,
  listMonths,
  parseReferenceDate,
  getSixMonthWindows,
  aggregateWindow,
  calculateChange,
  classifyPatterns,
  calculateComparisonMetrics,
};
