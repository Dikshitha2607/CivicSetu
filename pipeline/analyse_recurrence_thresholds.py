from pathlib import Path

import numpy as np
import pandas as pd


BASE_DIR = Path(__file__).resolve().parent.parent
INPUT_FILE = BASE_DIR / "data" / "civicsetu_cleaned_data.csv"
OUTPUT_DIR = Path(__file__).resolve().parent / "threshold_analysis"

REQUIRED_COLUMNS = [
    "Complaint ID",
    "Category",
    "Grievance Date",
    "Ward Name",
]
COMPLAINT_THRESHOLDS = [5, 10, 15, 20, 25, 30]
MONTH_SPREAD_THRESHOLDS = [2, 3, 4, 5]
RECOMMENDED_X = 5
RECOMMENDED_Y = 3
MONTHS_PER_WINDOW = 6
EXAMPLES_PER_TYPE = 3


def load_monthly_counts():
    """Load relevant columns, report exclusions, and aggregate valid rows monthly."""
    data = pd.read_csv(
        INPUT_FILE,
        usecols=REQUIRED_COLUMNS,
        dtype={column: "string" for column in REQUIRED_COLUMNS},
    )
    row_count = len(data)

    data["Ward Name"] = data["Ward Name"].str.strip()
    data["Category"] = data["Category"].str.strip()
    data["Complaint ID"] = data["Complaint ID"].str.strip()
    parsed_dates = pd.to_datetime(
        data["Grievance Date"].str.strip(),
        format="ISO8601",
        errors="coerce",
    )

    missing_ward = data["Ward Name"].isna() | data["Ward Name"].eq("")
    missing_category = data["Category"].isna() | data["Category"].eq("")
    missing_date = parsed_dates.isna()
    valid_rows = ~(missing_ward | missing_category | missing_date)

    valid_data = data.loc[
        valid_rows, ["Complaint ID", "Ward Name", "Category"]
    ].copy()
    valid_dates = parsed_dates.loc[valid_rows]
    valid_data["month"] = valid_dates.dt.to_period("M").astype(str)

    complaint_ids = valid_data["Complaint ID"]
    nonempty_ids = complaint_ids[complaint_ids.notna() & complaint_ids.ne("")]
    diagnostics = {
        "source_rows": row_count,
        "missing_ward_rows": int(missing_ward.sum()),
        "missing_category_rows": int(missing_category.sum()),
        "missing_or_invalid_date_rows": int(missing_date.sum()),
        "excluded_rows": int((~valid_rows).sum()),
        "eligible_complaint_rows": int(valid_rows.sum()),
        "missing_complaint_id_rows": int(
            (valid_rows & (data["Complaint ID"].isna() | data["Complaint ID"].eq(""))).sum()
        ),
        "duplicate_complaint_id_rows": int(nonempty_ids.duplicated().sum()),
        "date_start": valid_dates.min().date().isoformat(),
        "date_through": valid_dates.max().date().isoformat(),
    }

    monthly_counts = (
        valid_data.groupby(
            ["Ward Name", "Category", "month"],
            sort=False,
            observed=True,
        )
        .size()
        .rename("complaints")
        .reset_index()
    )
    return monthly_counts, diagnostics


def build_window_metrics(monthly_counts):
    """Build vectorized metrics for every non-empty pair in every full window."""
    first_month = pd.Period(monthly_counts["month"].min(), freq="M")
    last_month = pd.Period(monthly_counts["month"].max(), freq="M")
    calendar_months = pd.period_range(first_month, last_month, freq="M").astype(str)

    if len(calendar_months) < MONTHS_PER_WINDOW:
        raise ValueError("The dataset must cover at least six calendar months.")

    pattern_pairs = (
        monthly_counts[["Ward Name", "Category"]]
        .drop_duplicates()
        .sort_values(["Ward Name", "Category"], kind="stable")
        .reset_index(drop=True)
    )
    pair_index = pd.MultiIndex.from_frame(pattern_pairs)
    monthly_matrix = (
        monthly_counts.pivot(
            index=["Ward Name", "Category"],
            columns="month",
            values="complaints",
        )
        .reindex(index=pair_index, columns=calendar_months, fill_value=0)
        .fillna(0)
        .to_numpy(dtype=np.int64)
    )

    window_view = np.lib.stride_tricks.sliding_window_view(
        monthly_matrix,
        window_shape=MONTHS_PER_WINDOW,
        axis=1,
    )
    window_totals = window_view.sum(axis=2, dtype=np.int64)
    window_active_months = (window_view > 0).sum(axis=2)
    window_maximum = window_view.max(axis=2)
    window_averages = np.divide(
        window_totals,
        window_active_months,
        out=np.zeros(window_totals.shape, dtype=np.float64),
        where=window_active_months > 0,
    )

    pattern_indices, window_indices = np.nonzero(window_totals > 0)
    pattern_windows = pd.DataFrame(
        {
            "pattern_index": pattern_indices.astype(np.int32),
            "window_index": window_indices.astype(np.int16),
            "window_start_month": np.asarray(calendar_months)[window_indices],
            "window_end_month": np.asarray(calendar_months)[
                window_indices + MONTHS_PER_WINDOW - 1
            ],
            "total_complaints": window_totals[pattern_indices, window_indices],
            "active_months": window_active_months[
                pattern_indices, window_indices
            ].astype(np.int8),
            "average_per_active_month": window_averages[
                pattern_indices, window_indices
            ],
            "maximum_monthly_complaints": window_maximum[
                pattern_indices, window_indices
            ],
        }
    )

    metadata = {
        "calendar_months": calendar_months,
        "monthly_matrix": monthly_matrix,
        "window_totals": window_totals,
        "window_active_months": window_active_months,
        "pattern_pairs": pattern_pairs,
        "pattern_windows": pattern_windows,
        "window_count": len(calendar_months) - MONTHS_PER_WINDOW + 1,
        "unique_pattern_count": len(pattern_pairs),
        "observed_pattern_window_count": len(pattern_windows),
        "eligible_complaint_count": int(monthly_matrix.sum()),
    }
    return metadata


def save_complaint_count_distribution(metadata):
    """Save summary quantiles across active pattern-window observations."""
    totals = metadata["pattern_windows"]["total_complaints"].to_numpy()
    quantiles = np.quantile(totals, [0.50, 0.75, 0.90, 0.95, 0.99])
    summary = pd.DataFrame(
        [
            {
                "observation_scope": "Non-empty Ward-Category x six-calendar-month rolling window",
                "rolling_six_calendar_month_windows": metadata["window_count"],
                "unique_ward_category_patterns": metadata["unique_pattern_count"],
                "observed_pattern_windows": metadata[
                    "observed_pattern_window_count"
                ],
                "eligible_complaint_records": metadata[
                    "eligible_complaint_count"
                ],
                "minimum": int(totals.min()),
                "maximum": int(totals.max()),
                "mean": float(totals.mean()),
                "median": float(quantiles[0]),
                "p75": float(quantiles[1]),
                "p90": float(quantiles[2]),
                "p95": float(quantiles[3]),
                "p99": float(quantiles[4]),
            }
        ]
    )
    summary.to_csv(
        OUTPUT_DIR / "complaint_count_distribution.csv",
        index=False,
        float_format="%.4f",
    )


def save_monthly_spread_distribution(metadata):
    """Save active-month frequencies and overall mean/median spread."""
    active_months = metadata["pattern_windows"]["active_months"]
    counts = active_months.value_counts().reindex(range(1, 7), fill_value=0)
    total = len(active_months)
    distribution = pd.DataFrame(
        {
            "active_months": range(1, 7),
            "pattern_windows": counts.to_numpy(dtype=np.int64),
            "percentage_of_observed_pattern_windows": (
                counts.to_numpy(dtype=np.float64) / total * 100
            ),
        }
    )
    distribution["mean_active_months"] = float(active_months.mean())
    distribution["median_active_months"] = float(active_months.median())
    distribution["total_observed_pattern_windows"] = total
    distribution.to_csv(
        OUTPUT_DIR / "monthly_spread_distribution.csv",
        index=False,
        float_format="%.4f",
    )


def compare_thresholds(metadata):
    """Compare thresholds across windows and count associated source rows once."""
    totals = metadata["window_totals"]
    active_months = metadata["window_active_months"]

    rows = []
    for minimum_count in COMPLAINT_THRESHOLDS:
        for minimum_spread in MONTH_SPREAD_THRESHOLDS:
            qualifying_windows = (totals >= minimum_count) & (
                active_months >= minimum_spread
            )
            qualifying_pair_indices = np.flatnonzero(
                qualifying_windows.any(axis=1)
            )
            qualifying_window_count = int(qualifying_windows.sum())

            # Mark each pair-month once so overlapping windows do not duplicate
            # complaint records in the associated-complaint totals.
            associated_months = np.zeros(
                metadata["monthly_matrix"].shape,
                dtype=bool,
            )
            for window_index in range(metadata["window_count"]):
                pair_indices = np.flatnonzero(qualifying_windows[:, window_index])
                if pair_indices.size:
                    associated_months[
                        pair_indices[:, None],
                        np.arange(
                            window_index,
                            window_index + MONTHS_PER_WINDOW,
                        ),
                    ] = True

            associated_complaints = int(
                metadata["monthly_matrix"][associated_months].sum()
            )
            rows.append(
                {
                    "minimum_complaints_x": minimum_count,
                    "minimum_active_months_y": minimum_spread,
                    "unique_recurring_patterns": len(qualifying_pair_indices),
                    "percent_unique_patterns": (
                        len(qualifying_pair_indices)
                        / metadata["unique_pattern_count"]
                        * 100
                    ),
                    "qualifying_pattern_windows": qualifying_window_count,
                    "percent_observed_pattern_windows": (
                        qualifying_window_count
                        / metadata["observed_pattern_window_count"]
                        * 100
                    ),
                    "complaints_associated_unique": associated_complaints,
                    "percent_eligible_complaints_associated": (
                        associated_complaints
                        / metadata["eligible_complaint_count"]
                        * 100
                    ),
                }
            )

    results = pd.DataFrame(rows)
    results.to_csv(
        OUTPUT_DIR / "threshold_comparison.csv",
        index=False,
        float_format="%.4f",
    )
    return results


def select_examples(metadata):
    """Select actual examples from four requested activity/count profiles."""
    pattern_windows = metadata["pattern_windows"]
    totals = pattern_windows["total_complaints"]
    p25 = float(totals.quantile(0.25))
    p50 = float(totals.median())
    p75 = float(totals.quantile(0.75))
    p90 = float(totals.quantile(0.90))
    active = pattern_windows["active_months"]

    candidate_groups = [
        (
            "High count, concentrated in 1-2 months",
            pattern_windows.loc[(active <= 2) & (totals >= p90)].sort_values(
                ["total_complaints", "active_months"],
                ascending=[False, True],
            ),
            pattern_windows.loc[active <= 2].sort_values(
                ["total_complaints", "active_months"],
                ascending=[False, True],
            ),
        ),
        (
            "Moderate count, spread across 3-4 months",
            pattern_windows.loc[
                (active >= 3)
                & (active <= 4)
                & (totals >= p25)
                & (totals <= p75)
            ].assign(distance_from_median=lambda frame: (frame["total_complaints"] - p50).abs())
            .sort_values(["distance_from_median", "active_months"]),
            pattern_windows.loc[(active >= 3) & (active <= 4)]
            .assign(distance_from_median=lambda frame: (frame["total_complaints"] - p50).abs())
            .sort_values(["distance_from_median", "active_months"]),
        ),
        (
            "High count, active in 5-6 months",
            pattern_windows.loc[(active >= 5) & (totals >= p90)].sort_values(
                ["total_complaints", "active_months"],
                ascending=[False, False],
            ),
            pattern_windows.loc[active >= 5].sort_values(
                ["total_complaints", "active_months"],
                ascending=[False, False],
            ),
        ),
        (
            "Low count, active in 1 month",
            pattern_windows.loc[(active == 1) & (totals <= p25)].sort_values(
                ["total_complaints", "window_end_month"],
                ascending=[True, False],
            ),
            pattern_windows.loc[active == 1].sort_values(
                ["total_complaints", "window_end_month"],
                ascending=[True, False],
            ),
        ),
    ]

    examples = []
    pairs = metadata["pattern_pairs"]
    month_counts = metadata["monthly_matrix"]
    for example_type, preferred, fallback in candidate_groups:
        candidates = preferred if not preferred.empty else fallback
        candidates = candidates.drop_duplicates("pattern_index").head(
            EXAMPLES_PER_TYPE
        )

        for example_number, (_, row) in enumerate(candidates.iterrows(), start=1):
            pattern_index = int(row["pattern_index"])
            window_index = int(row["window_index"])
            pair = pairs.iloc[pattern_index]
            example = {
                "example_type": example_type,
                "example_number": example_number,
                "ward_name": pair["Ward Name"],
                "category": pair["Category"],
                "window_start_month": row["window_start_month"],
                "window_end_month": row["window_end_month"],
                "total_complaints": int(row["total_complaints"]),
                "active_months": int(row["active_months"]),
                "average_per_active_month": float(row["average_per_active_month"]),
                "maximum_monthly_complaints": int(
                    row["maximum_monthly_complaints"]
                ),
            }
            for offset in range(MONTHS_PER_WINDOW):
                month = metadata["calendar_months"][window_index + offset]
                example[f"month_{offset + 1}"] = month
                example[f"month_{offset + 1}_complaints"] = int(
                    month_counts[pattern_index, window_index + offset]
                )
            examples.append(example)

    example_frame = pd.DataFrame(examples)
    example_frame.to_csv(
        OUTPUT_DIR / "representative_patterns.csv",
        index=False,
        float_format="%.4f",
    )
    return example_frame


def format_percent(value):
    return f"{value:.2f}%"


def build_report(diagnostics, metadata, examples, thresholds):
    """Write a concise, reproducible interpretation of the generated tables."""
    totals = metadata["pattern_windows"]["total_complaints"]
    spread = metadata["pattern_windows"]["active_months"]
    count_stats = {
        "minimum": int(totals.min()),
        "maximum": int(totals.max()),
        "mean": float(totals.mean()),
        "median": float(totals.median()),
        "p75": float(totals.quantile(0.75)),
        "p90": float(totals.quantile(0.90)),
        "p95": float(totals.quantile(0.95)),
        "p99": float(totals.quantile(0.99)),
    }

    recommendation = thresholds.loc[
        (thresholds["minimum_complaints_x"] == RECOMMENDED_X)
        & (thresholds["minimum_active_months_y"] == RECOMMENDED_Y)
    ].iloc[0]
    lenient = thresholds.loc[
        (thresholds["minimum_complaints_x"] == 5)
        & (thresholds["minimum_active_months_y"] == 2)
    ].iloc[0]
    narrower = thresholds.loc[
        (thresholds["minimum_complaints_x"] == 10)
        & (thresholds["minimum_active_months_y"] == 3)
    ].iloc[0]
    stricter = thresholds.loc[
        (thresholds["minimum_complaints_x"] == 15)
        & (thresholds["minimum_active_months_y"] == 4)
    ].iloc[0]

    spread_lines = []
    for active_months in range(1, 7):
        count = int((spread == active_months).sum())
        spread_lines.append(
            f"  {active_months} active month(s): {count:,} "
            f"({format_percent(count / len(spread) * 100)})"
        )

    threshold_lines = [
        "X   Y   Unique patterns   Pattern %   Complaints associated   Complaint %"
    ]
    for _, row in thresholds.iterrows():
        threshold_lines.append(
            f"{int(row['minimum_complaints_x']):<3} "
            f"{int(row['minimum_active_months_y']):<3} "
            f"{int(row['unique_recurring_patterns']):>8,} "
            f"{row['percent_unique_patterns']:>9.2f}% "
            f"{int(row['complaints_associated_unique']):>20,} "
            f"{row['percent_eligible_complaints_associated']:>10.2f}%"
        )

    example_lines = []
    for _, example in examples.iterrows():
        monthly_values = [
            f"{example[f'month_{month_number}']}: "
            f"{int(example[f'month_{month_number}_complaints'])}"
            for month_number in range(1, MONTHS_PER_WINDOW + 1)
        ]
        example_lines.append(
            f"  {example['example_type']}: "
            f"{example['ward_name']} / {example['category']}; "
            f"{int(example['total_complaints'])} complaints in "
            f"{int(example['active_months'])} active month(s), "
            f"{example['window_start_month']}–{example['window_end_month']}; "
            + ", ".join(monthly_values)
        )

    report = f"""CivicSetu six-month recurrence threshold analysis
================================================

Method
------
Input: {INPUT_FILE}
Source rows: {diagnostics['source_rows']:,}
Eligible complaint rows: {diagnostics['eligible_complaint_rows']:,}
Excluded rows (missing/invalid Ward, Category, or date): {diagnostics['excluded_rows']:,}
  Missing Ward Name: {diagnostics['missing_ward_rows']:,}
  Missing Category: {diagnostics['missing_category_rows']:,}
  Missing/invalid Grievance Date: {diagnostics['missing_or_invalid_date_rows']:,}
Blank Complaint IDs among eligible rows: {diagnostics['missing_complaint_id_rows']:,}
Repeated Complaint ID rows among eligible rows: {diagnostics['duplicate_complaint_id_rows']:,}
Observed date range: {diagnostics['date_start']} to {diagnostics['date_through']}
Unique Ward–Category patterns: {metadata['unique_pattern_count']:,}
Rolling six-calendar-month windows: {metadata['window_count']:,}
Window ends: {metadata['pattern_windows']['window_end_month'].min()} to
  {metadata['pattern_windows']['window_end_month'].max()} (six consecutive calendar months per window)
Observed non-empty pattern-windows: {metadata['observed_pattern_window_count']:,}

Each monthly value is the number of source rows for one exact Ward Name + Category
pair in that calendar month. Windows move forward one calendar month at a time.
Only the six months in a window are read for its metrics; later months are not used.
The first month, November 2021, is observed from November 22 onward, and the final
month, August 2026, is observed through August 21. Their counts are partial-month
observations, not evidence that missing days had zero complaints. Counts are row
counts; IDs are inspected but rows are not deduplicated.

Distribution of six-month complaint counts
-------------------------------------------
The following distribution uses non-empty Ward–Category/window observations;
Inactive pairs in a window are not counted as observed patterns.
Minimum: {count_stats['minimum']:,}
Maximum: {count_stats['maximum']:,}
Mean: {count_stats['mean']:.2f}
Median: {count_stats['median']:.2f}
75th percentile: {count_stats['p75']:.2f}
90th percentile: {count_stats['p90']:.2f}
95th percentile: {count_stats['p95']:.2f}
99th percentile: {count_stats['p99']:.2f}

Monthly spread among observed pattern-windows
---------------------------------------------
Mean active months: {spread.mean():.2f}
Median active months: {spread.median():.0f}
{chr(10).join(spread_lines)}

Threshold trade-offs
--------------------
X and Y must both be met within at least one rolling six-month window.
Unique recurring patterns counts each Ward–Category pair once if any window
qualifies. Pattern % uses all {metadata['unique_pattern_count']:,} unique pairs.
Complaints associated counts source complaint rows inside qualifying windows,
deduplicated by Ward–Category and month so overlapping windows do not count a
complaint more than once. Complaint % uses all {metadata['eligible_complaint_count']:,}
eligible complaint rows. The comparison CSV also reports qualifying pattern-windows.

{chr(10).join(threshold_lines)}

Lower thresholds are more lenient and flag more patterns; higher thresholds are
stricter and may miss lower-volume but repeated activity. Raising Y specifically
reduces one- or two-month spikes; raising X favors higher volume but can exclude
consistent low-volume patterns. Review both pattern coverage and complaint
coverage rather than optimizing either percentage alone.

Recommendation for discussion (not implemented)
------------------------------------------------
Candidate: X = {RECOMMENDED_X} complaints and Y = {RECOMMENDED_Y} active months.
It identifies {int(recommendation['unique_recurring_patterns']):,} unique patterns
({recommendation['percent_unique_patterns']:.2f}%) and associates
{int(recommendation['complaints_associated_unique']):,} unique complaint rows
({recommendation['percent_eligible_complaints_associated']:.2f}%).
This requires activity in at least half the window, so a one- or two-month spike
cannot qualify. The observed median is 6 complaints across 3 active months, placing
this candidate near the center of the positive pattern-window distribution and
matching the example of 6 complaints over 3 months. It is a reasonable starting
point if the goal is to retain lower-volume repeated issues.

For comparison, the more lenient X=5, Y=2 flags
{int(lenient['unique_recurring_patterns']):,} patterns
({lenient['percent_unique_patterns']:.2f}%) and associates
{int(lenient['complaints_associated_unique']):,} complaints
({lenient['percent_eligible_complaints_associated']:.2f}%).
The narrower X=10, Y=3 alternative flags
{int(narrower['unique_recurring_patterns']):,} patterns
({narrower['percent_unique_patterns']:.2f}%) and associates
{int(narrower['complaints_associated_unique']):,} complaints
({narrower['percent_eligible_complaints_associated']:.2f}%).
The stricter X=15, Y=4 flags
{int(stricter['unique_recurring_patterns']):,} patterns
({stricter['percent_unique_patterns']:.2f}%) and associates
{int(stricter['complaints_associated_unique']):,} complaints
({stricter['percent_eligible_complaints_associated']:.2f}%).
Before adopting any value, inspect representative patterns and decide whether
lower-volume repeated issues should remain in scope. Complaint coverage is a
descriptive share of source rows, not a precision/recall score or evidence that a
pattern caused multiple reports of the same physical incident. No threshold is
implemented by this analysis.

Representative actual patterns
-------------------------------
Examples are selected from the observed data. The six monthly counts are shown
in chronological order; zero means no complaint row for that pair in that month.
{chr(10).join(example_lines)}

Outputs
-------
complaint_count_distribution.csv
monthly_spread_distribution.csv
threshold_comparison.csv
representative_patterns.csv
"""
    (OUTPUT_DIR / "threshold_analysis_report.txt").write_text(
        report,
        encoding="utf-8",
    )


def main():
    if not INPUT_FILE.is_file():
        raise FileNotFoundError(f"Cleaned dataset not found: {INPUT_FILE}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Reading cleaned dataset: {INPUT_FILE}")
    monthly_counts, diagnostics = load_monthly_counts()
    metadata = build_window_metrics(monthly_counts)

    save_complaint_count_distribution(metadata)
    save_monthly_spread_distribution(metadata)
    thresholds = compare_thresholds(metadata)
    examples = select_examples(metadata)
    build_report(
        diagnostics,
        metadata,
        examples,
        thresholds,
    )

    print(f"Valid complaint rows: {diagnostics['eligible_complaint_rows']:,}")
    print(f"Excluded rows: {diagnostics['excluded_rows']:,}")
    print(f"Unique Ward–Category patterns: {metadata['unique_pattern_count']:,}")
    print(f"Rolling six-calendar-month windows: {metadata['window_count']:,}")
    print(
        "Observed pattern-windows: "
        f"{metadata['observed_pattern_window_count']:,}"
    )
    print(f"Saved analysis outputs to: {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
