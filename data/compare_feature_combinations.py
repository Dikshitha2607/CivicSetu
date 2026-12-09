from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import (
    calinski_harabasz_score,
    davies_bouldin_score,
    silhouette_score,
)
from sklearn.preprocessing import StandardScaler


DATA_DIR = Path(__file__).resolve().parent
FEATURES_PATH = DATA_DIR / "recurrence_features.csv"
OUTPUT_DIR = DATA_DIR / "feature_combination_results"
DATASET_MONTHS = 58
RANDOM_STATE = 42
SILHOUETTE_SAMPLE_SIZE = 2000

# These alternatives separate dimensions rather than stacking strongly
# correlated proxies. The original model is included as a direct baseline.
FEATURE_SETS = {
    "Original four-feature baseline": {
        "features": [
            "Average Complaints per Active Month",
            "Full Period Active Ratio",
            "Active Runs",
            "Longest Consecutive Months",
        ],
        "log_features": [
            "Average Complaints per Active Month",
            "Active Runs",
            "Longest Consecutive Months",
        ],
    },
    "Intensity + full-period frequency + runs": {
        "features": [
            "Average Complaints per Active Month",
            "Full Period Active Ratio",
            "Active Runs",
        ],
        "log_features": [
            "Average Complaints per Active Month",
            "Active Runs",
        ],
    },
    "Intensity + within-span ratio + runs": {
        "features": [
            "Average Complaints per Active Month",
            "Active Ratio",
            "Active Runs",
        ],
        "log_features": [
            "Average Complaints per Active Month",
            "Active Runs",
        ],
    },
    "Total burden + within-span ratio + runs": {
        "features": ["Total Complaints", "Active Ratio", "Active Runs"],
        "log_features": ["Total Complaints", "Active Runs"],
    },
    "Peak intensity + full-period frequency + longest run": {
        "features": [
            "Maximum Monthly Complaints",
            "Full Period Active Ratio",
            "Longest Consecutive Months",
        ],
        "log_features": [
            "Maximum Monthly Complaints",
            "Longest Consecutive Months",
        ],
    },
    "Intensity + full-period frequency + inactive gaps": {
        "features": [
            "Average Complaints per Active Month",
            "Full Period Active Ratio",
            "Inactive Gap Months",
        ],
        "log_features": [
            "Average Complaints per Active Month",
            "Inactive Gap Months",
        ],
    },
}


def load_features():
    """Load existing features and recreate the ratio used by the baseline."""
    features = pd.read_csv(FEATURES_PATH)
    features["Full Period Active Ratio"] = (
        features["Active Months"] / DATASET_MONTHS
    ).round(3)
    return features


def print_correlations(features):
    """Save Spearman correlations and report highly correlated feature pairs."""
    numeric_features = features.select_dtypes(include="number")
    correlations = numeric_features.corr(method="spearman")
    correlations.to_csv(OUTPUT_DIR / "feature_correlations_spearman.csv")

    print("Spearman feature pairs with |correlation| >= 0.80:")
    found_pair = False
    columns = correlations.columns
    for i, first in enumerate(columns):
        for second in columns[i + 1 :]:
            value = correlations.loc[first, second]
            if abs(value) >= 0.80:
                found_pair = True
                print(f"  {first} <-> {second}: {value:.3f}")
    if not found_pair:
        print("  None")


def prepare_matrix(features, feature_names, log_features):
    """Log-transform selected nonnegative features and standardize the set."""
    X = features[feature_names].copy()
    X[log_features] = np.log1p(X[log_features])
    return StandardScaler().fit_transform(X)


def evaluate_feature_sets(features):
    """Evaluate every feature set with consistent K-Means settings."""
    rows = []
    for set_name, specification in FEATURE_SETS.items():
        X_scaled = prepare_matrix(
            features,
            specification["features"],
            specification["log_features"],
        )

        for k in range(2, 9):
            model = KMeans(
                n_clusters=k,
                random_state=RANDOM_STATE,
                n_init=10,
            )
            labels = model.fit_predict(X_scaled)
            sizes = pd.Series(labels).value_counts()
            rows.append(
                {
                    "Feature Combination": set_name,
                    "Features": " | ".join(specification["features"]),
                    "Clusters": k,
                    "Silhouette Score": silhouette_score(
                        X_scaled,
                        labels,
                        sample_size=SILHOUETTE_SAMPLE_SIZE,
                        random_state=RANDOM_STATE,
                    ),
                    "Davies-Bouldin Index": davies_bouldin_score(
                        X_scaled, labels
                    ),
                    "Calinski-Harabasz Score": calinski_harabasz_score(
                        X_scaled, labels
                    ),
                    "Smallest Cluster": int(sizes.min()),
                    "Largest Cluster": int(sizes.max()),
                    "Cluster Size Balance": float(sizes.min() / sizes.max()),
                }
            )

    return pd.DataFrame(rows)


def add_metric_ranks(results):
    """Create an equal-weight screening rank across four complementary metrics."""
    ranked = results.copy()
    within_k = ranked.groupby("Clusters", sort=False)
    ranked["Silhouette Rank"] = within_k["Silhouette Score"].rank(
        ascending=False, method="average"
    )
    ranked["Davies-Bouldin Rank"] = within_k["Davies-Bouldin Index"].rank(
        ascending=True, method="average"
    )
    ranked["Calinski-Harabasz Rank"] = within_k[
        "Calinski-Harabasz Score"
    ].rank(ascending=False, method="average")
    ranked["Balance Rank"] = within_k["Cluster Size Balance"].rank(
        ascending=False, method="average"
    )
    rank_columns = [
        "Silhouette Rank",
        "Davies-Bouldin Rank",
        "Calinski-Harabasz Rank",
        "Balance Rank",
    ]
    ranked["Mean Metric Rank"] = ranked[rank_columns].mean(axis=1)
    ranked["Rank Within Cluster Count"] = ranked.groupby("Clusters")[
        "Mean Metric Rank"
    ].rank(method="min")
    return ranked


def save_solution_profiles(features, set_name, k, file_prefix):
    """Save assignments and raw-feature profiles for a selected model."""
    specification = FEATURE_SETS[set_name]
    X_scaled = prepare_matrix(
        features,
        specification["features"],
        specification["log_features"],
    )
    labels = KMeans(
        n_clusters=k,
        random_state=RANDOM_STATE,
        n_init=10,
    ).fit_predict(X_scaled)
    label_column = "Cluster"
    profiled = features.assign(**{label_column: labels})
    raw_features = list(features.select_dtypes(include="number").columns)

    assignments = features[["Ward Name", "Category"]].copy()
    assignments[label_column] = labels
    assignments.to_csv(
        OUTPUT_DIR / f"{file_prefix}_assignments.csv", index=False
    )
    means = profiled.groupby(label_column)[raw_features].mean()
    medians = profiled.groupby(label_column)[raw_features].median()
    means.to_csv(OUTPUT_DIR / f"{file_prefix}_cluster_means.csv")
    medians.to_csv(OUTPUT_DIR / f"{file_prefix}_cluster_medians.csv")

    sizes = pd.Series(labels).value_counts().sort_index()
    pd.DataFrame(
        {
            "Cluster": sizes.index,
            "Size": sizes.values,
            "Percentage": sizes.values / len(labels) * 100,
        }
    ).to_csv(OUTPUT_DIR / f"{file_prefix}_cluster_sizes.csv", index=False)

    print(f"\n{file_prefix}: cluster sizes")
    print(sizes.to_string())
    print("Mean profile of the selected features (original units):")
    print(means[specification["features"]].round(3).to_string())


def main():
    OUTPUT_DIR.mkdir(exist_ok=True)
    features = load_features()
    print(f"Loaded {len(features):,} Ward-Category rows.")
    print_correlations(features)

    results = add_metric_ranks(evaluate_feature_sets(features))
    comparison_path = OUTPUT_DIR / "feature_combination_comparison.csv"
    results.to_csv(comparison_path, index=False)

    summary = (
        results.groupby("Feature Combination", as_index=False)["Mean Metric Rank"]
        .mean()
        .rename(columns={"Mean Metric Rank": "Average Rank Across k"})
        .sort_values("Average Rank Across k")
    )
    summary.to_csv(OUTPUT_DIR / "feature_combination_summary.csv", index=False)

    print("\nFeature combinations:")
    for name, specification in FEATURE_SETS.items():
        print(f"  {name}: {', '.join(specification['features'])}")

    print("\nTop-ranked combinations within each cluster count:")
    for k in range(2, 9):
        top = (
            results[results["Clusters"] == k]
            .sort_values("Mean Metric Rank")
            .iloc[0]
        )
        print(
            f"  k={k}: {top['Feature Combination']} "
            f"(mean rank {top['Mean Metric Rank']:.2f}; "
            f"silhouette {top['Silhouette Score']:.4f}; "
            f"DB {top['Davies-Bouldin Index']:.4f}; "
            f"CH {top['Calinski-Harabasz Score']:.2f}; "
            f"smallest/largest {int(top['Smallest Cluster'])}/"
            f"{int(top['Largest Cluster'])})"
        )

    best_set_name = summary.iloc[0]["Feature Combination"]
    best_configuration = (
        results[results["Feature Combination"] == best_set_name]
        .sort_values("Mean Metric Rank")
        .iloc[0]
    )
    print("\nBest overall feature set by average multi-metric rank across k:")
    print(
        f"  {best_set_name}; selected k={int(best_configuration['Clusters'])} "
        f"(within-k mean rank {best_configuration['Mean Metric Rank']:.2f})"
    )
    save_solution_profiles(
        features,
        best_set_name,
        int(best_configuration["Clusters"]),
        "selected_solution",
    )
    save_solution_profiles(
        features,
        "Original four-feature baseline",
        3,
        "original_baseline_k3",
    )

    # The original k=3 row makes the requested baseline comparison explicit.
    baseline = results[
        (results["Feature Combination"] == "Original four-feature baseline")
        & (results["Clusters"] == 3)
    ].iloc[0]
    print("\nOriginal four-feature baseline at k=3:")
    print(
        f"  Silhouette={baseline['Silhouette Score']:.4f}, "
        f"DB={baseline['Davies-Bouldin Index']:.4f}, "
        f"CH={baseline['Calinski-Harabasz Score']:.2f}, "
        f"smallest={int(baseline['Smallest Cluster'])}, "
        f"largest={int(baseline['Largest Cluster'])}"
    )
    print(f"\nSaved comparison table to: {comparison_path}")
    print(
        "The mean metric rank is a screening aid (lower is better), "
        "not a replacement for inspecting cluster profiles."
    )


if __name__ == "__main__":
    main()
