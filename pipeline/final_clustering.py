from pathlib import Path
import sys

import joblib
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

FEATURE_COLUMNS = ["Total Complaints", "Active Ratio", "Active Runs"]
LOG_COLUMNS = ["Total Complaints", "Active Runs"]
OUTPUT_FEATURE_COLUMNS = [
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
    "Full Period Active Ratio",
]
NUMERIC_COLUMNS = [
    "Total Complaints",
    "Active Months",
    "Observed Span Months",
    "Active Runs",
    "Longest Consecutive Months",
    "Maximum Monthly Complaints",
    "Average Complaints per Active Month",
]
KMEANS_SETTINGS = {"n_clusters": 4, "random_state": 42, "n_init": 10}


def find_input_file(filename):
    """Look in the current folder, then the project's data folder."""
    current_path = Path.cwd() / filename
    data_path = Path(__file__).resolve().parent.parent / "data" / filename
    if current_path.is_file():
        return current_path
    if data_path.is_file():
        return data_path
    raise FileNotFoundError(
        f"Could not find {filename} in the current folder or {data_path.parent}."
    )


def load_inputs():
    """Load recurrence features and count distinct months in the cleaned data."""
    recurrence_path = find_input_file("recurrence_features.csv")
    cleaned_path = find_input_file("civicsetu_cleaned_data.csv")

    required_columns = set(OUTPUT_FEATURE_COLUMNS) - {
        "Active Ratio",
        "Full Period Active Ratio",
    }
    features = pd.read_csv(recurrence_path)
    missing_columns = sorted(required_columns - set(features.columns))
    if missing_columns:
        raise ValueError(
            "recurrence_features.csv is missing required columns: "
            + ", ".join(missing_columns)
        )

    try:
        months = pd.read_csv(cleaned_path, usecols=["Year-Month"])["Year-Month"]
    except ValueError as error:
        raise ValueError(
            "civicsetu_cleaned_data.csv must contain a 'Year-Month' column."
        ) from error

    observation_period = int(months.nunique(dropna=True))
    if observation_period == 0:
        raise ValueError("No valid Year-Month values were found.")

    return features, observation_period


def validate_and_prepare(features, observation_period):
    """Check inputs, recalculate activity ratios, then scale model features."""
    required_data = ["Ward Name", "Category"] + NUMERIC_COLUMNS
    missing_values = features[required_data].isna().sum()
    missing_values = missing_values[missing_values > 0]
    if not missing_values.empty:
        details = ", ".join(
            f"{column}: {count}" for column, count in missing_values.items()
        )
        raise ValueError(f"Missing values in required columns ({details}).")

    numeric_data = features[NUMERIC_COLUMNS].apply(pd.to_numeric, errors="coerce")
    if numeric_data.isna().any().any():
        raise ValueError("A required numeric feature contains a non-numeric value.")
    if not np.isfinite(numeric_data.to_numpy()).all():
        raise ValueError("A required numeric feature contains an infinite value.")
    features[NUMERIC_COLUMNS] = numeric_data

    if (features["Observed Span Months"] <= 0).any():
        raise ValueError("'Observed Span Months' must be greater than zero.")
    if (features[["Total Complaints", "Active Runs"]] < 0).any().any():
        raise ValueError("Total Complaints and Active Runs must be nonnegative.")

    # Recalculate these ratios using the current data and observation window.
    features["Active Ratio"] = (
        features["Active Months"] / features["Observed Span Months"]
    )
    features["Full Period Active Ratio"] = (
        features["Active Months"] / observation_period
    )

    X = features[FEATURE_COLUMNS].copy()
    X[LOG_COLUMNS] = np.log1p(X[LOG_COLUMNS])
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)
    return features, scaler, X_scaled


def create_cluster_summary(features):
    """Summarize cluster sizes and raw-feature means and medians."""
    summary = features.groupby("Cluster").agg(
        **{
            "Cluster Size": ("Cluster", "size"),
            "Mean Total Complaints": ("Total Complaints", "mean"),
            "Median Total Complaints": ("Total Complaints", "median"),
            "Mean Active Ratio": ("Active Ratio", "mean"),
            "Median Active Ratio": ("Active Ratio", "median"),
            "Mean Active Runs": ("Active Runs", "mean"),
            "Median Active Runs": ("Active Runs", "median"),
        }
    )
    summary["Percentage"] = summary["Cluster Size"] / len(features) * 100
    summary = summary.reset_index()
    return summary[
        [
            "Cluster",
            "Cluster Size",
            "Percentage",
            "Mean Total Complaints",
            "Median Total Complaints",
            "Mean Active Ratio",
            "Median Active Ratio",
            "Mean Active Runs",
            "Median Active Runs",
        ]
    ]


def main():
    try:
        features, observation_period = load_inputs()
        features, scaler, X_scaled = validate_and_prepare(
            features, observation_period
        )
    except (FileNotFoundError, ValueError) as error:
        print(f"Error: {error}")
        sys.exit(1)

    model = KMeans(**KMEANS_SETTINGS)
    features["Cluster"] = model.fit_predict(X_scaled)
    if sorted(features["Cluster"].unique()) != [0, 1, 2, 3]:
        raise RuntimeError("K-Means did not produce all four cluster labels.")

    output_dir = Path.cwd() / "final_model_outputs"
    output_dir.mkdir(exist_ok=True)

    result_columns = OUTPUT_FEATURE_COLUMNS + ["Cluster"]
    features[result_columns].to_csv(
        output_dir / "clustered_recurrence_results.csv",
        index=False,
    )

    summary = create_cluster_summary(features)
    summary.to_csv(output_dir / "cluster_summary.csv", index=False)
    joblib.dump(model, output_dir / "kmeans_model.pkl")
    joblib.dump(scaler, output_dir / "scaler.pkl")

    sizes = summary[["Cluster", "Cluster Size", "Percentage"]]
    print(f"Total Ward-Category records: {len(features):,}")
    print(f"Number of clusters: {model.n_clusters}")
    print("\nCluster sizes and percentages:")
    print(sizes.round(2).to_string(index=False))
    print("\nCluster summary:")
    print(summary.round(3).to_string(index=False))
    print(f"\nOutputs saved in: {output_dir.resolve()}")
    for filename in [
        "clustered_recurrence_results.csv",
        "cluster_summary.csv",
        "kmeans_model.pkl",
        "scaler.pkl",
    ]:
        print(f"  {output_dir / filename}")


if __name__ == "__main__":
    main()
