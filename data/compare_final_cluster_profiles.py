from pathlib import Path
import sys

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import (
    calinski_harabasz_score,
    davies_bouldin_score,
    silhouette_score,
)
from sklearn.preprocessing import StandardScaler


FEATURES_FILE = Path.cwd() / "recurrence_features.csv"
OUTPUT_DIR = Path.cwd() / "final_cluster_profile_comparison"
FEATURE_COLUMNS = ["Total Complaints", "Active Ratio", "Active Runs"]
LOG_COLUMNS = ["Total Complaints", "Active Runs"]
CLUSTER_COUNTS = (3, 4)


def load_features():
    """Load the input file and check that all required columns are present."""
    if not FEATURES_FILE.is_file():
        raise FileNotFoundError(
            f"Could not find {FEATURES_FILE}. Run this script from the folder "
            "containing recurrence_features.csv."
        )

    data = pd.read_csv(FEATURES_FILE)
    required_columns = ["Ward Name", "Category"] + FEATURE_COLUMNS
    missing_columns = [column for column in required_columns if column not in data]
    if missing_columns:
        raise ValueError(f"Missing required columns: {', '.join(missing_columns)}")

    values = data[FEATURE_COLUMNS].to_numpy(dtype=float)
    if not np.isfinite(values).all():
        raise ValueError("Selected clustering features contain missing or infinite values.")
    if (values[:, [0, 2]] < 0).any():
        raise ValueError("Total Complaints and Active Runs must be nonnegative for log1p.")

    return data


def prepare_features(data):
    """Log-transform count features and standardize all three selected features."""
    X = data[FEATURE_COLUMNS].copy()
    X[LOG_COLUMNS] = np.log1p(X[LOG_COLUMNS])
    return StandardScaler().fit_transform(X)


def save_cluster_profile(data, labels, k):
    """Save cluster sizes and raw-feature means and medians."""
    labeled_data = data.assign(Cluster=labels)
    profile = labeled_data.groupby("Cluster")[FEATURE_COLUMNS].agg(
        ["mean", "median"]
    )
    profile.columns = [
        f"{feature} {statistic.title()}"
        for feature, statistic in profile.columns
    ]

    sizes = pd.Series(labels).value_counts().sort_index()
    profile.insert(0, "Cluster Size", sizes)
    profile.insert(1, "Percentage", sizes / len(data) * 100)
    profile = profile.reset_index()

    output_path = OUTPUT_DIR / f"k{k}_cluster_profiles.csv"
    profile.to_csv(output_path, index=False)
    print(f"\nK-Means k={k} cluster profiles:")
    print(profile.round(2).to_string(index=False))


def save_assignments(data, labels, k):
    """Save each Ward-Category record with its assigned cluster label."""
    assignments = data[["Ward Name", "Category"]].copy()
    assignments["Cluster"] = labels
    assignments.to_csv(
        OUTPUT_DIR / f"cluster_assignments_k{k}.csv",
        index=False,
    )


def save_pca_plot(X_pca, variance_ratio, labels, k):
    """Save one PCA scatter plot with a legend for each cluster."""
    plt.figure(figsize=(9, 7))
    for cluster in range(k):
        cluster_mask = labels == cluster
        plt.scatter(
            X_pca[cluster_mask, 0],
            X_pca[cluster_mask, 1],
            s=16,
            alpha=0.65,
            label=f"Cluster {cluster}",
        )

    plt.xlabel(f"PC1 ({variance_ratio[0] * 100:.2f}% variance)")
    plt.ylabel(f"PC2 ({variance_ratio[1] * 100:.2f}% variance)")
    plt.title(f"CivicSetu K-Means Clusters (k={k}) — PCA Projection")
    plt.legend(title="Cluster")
    plt.tight_layout()
    plt.savefig(OUTPUT_DIR / f"k{k}_pca.png", dpi=300)
    plt.close()


def main():
    try:
        data = load_features()
    except (FileNotFoundError, ValueError) as error:
        print(f"Error: {error}")
        sys.exit(1)

    OUTPUT_DIR.mkdir(exist_ok=True)
    X_scaled = prepare_features(data)

    # Use one PCA projection so both plots share the same two-dimensional axes.
    pca = PCA(n_components=2)
    X_pca = pca.fit_transform(X_scaled)
    variance_ratio = pca.explained_variance_ratio_

    metric_rows = []
    for k in CLUSTER_COUNTS:
        model = KMeans(n_clusters=k, random_state=42, n_init=10)
        labels = model.fit_predict(X_scaled)

        save_cluster_profile(data, labels, k)
        save_assignments(data, labels, k)
        save_pca_plot(X_pca, variance_ratio, labels, k)

        metric_rows.append(
            {
                "Experiment": f"K-Means k={k}",
                "Clusters": k,
                "Silhouette Score": silhouette_score(X_scaled, labels),
                "Davies-Bouldin Index": davies_bouldin_score(X_scaled, labels),
                "Calinski-Harabasz Index": calinski_harabasz_score(
                    X_scaled, labels
                ),
            }
        )

    metrics = pd.DataFrame(metric_rows)
    metrics.to_csv(OUTPUT_DIR / "cluster_metrics_comparison.csv", index=False)

    print("\nPCA explained variance:")
    print(f"  PC1: {variance_ratio[0] * 100:.2f}%")
    print(f"  PC2: {variance_ratio[1] * 100:.2f}%")
    print("\nCluster metrics:")
    print(metrics.round(4).to_string(index=False))
    print(f"\nAll outputs saved in: {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
