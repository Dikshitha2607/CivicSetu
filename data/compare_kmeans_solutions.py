from pathlib import Path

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


DATA_DIR = Path(__file__).resolve().parent
FEATURES_PATH = DATA_DIR / "recurrence_features.csv"
OUTPUT_DIR = DATA_DIR / "cluster_results"

CLUSTERING_FEATURES = [
    "Average Complaints per Active Month",
    "Full Period Active Ratio",
    "Active Runs",
    "Longest Consecutive Months",
]
LOG_FEATURES = [
    "Average Complaints per Active Month",
    "Active Runs",
    "Longest Consecutive Months",
]
PROFILE_FEATURES = CLUSTERING_FEATURES
CLUSTER_COUNTS = (3, 5)


def main():
    # Load the existing Ward-Category features and recreate the ratio used before.
    features = pd.read_csv(FEATURES_PATH)
    dataset_months = 58
    features["Full Period Active Ratio"] = (
        features["Active Months"] / dataset_months
    ).round(3)

    # Apply the same log1p and StandardScaler preprocessing as the comparison run.
    X = features[CLUSTERING_FEATURES].copy()
    X[LOG_FEATURES] = np.log1p(X[LOG_FEATURES])
    X_scaled = StandardScaler().fit_transform(X)

    # Fit PCA once on the same scaled matrix, then project both solutions.
    pca = PCA(n_components=2)
    X_pca = pca.fit_transform(X_scaled)
    variance = pca.explained_variance_ratio_
    print("PCA explained variance ratio:")
    print(f"  PC1: {variance[0]:.4f} ({variance[0] * 100:.2f}%)")
    print(f"  PC2: {variance[1]:.4f} ({variance[1] * 100:.2f}%)")
    print(f"  Combined: {variance.sum():.4f} ({variance.sum() * 100:.2f}%)")

    OUTPUT_DIR.mkdir(exist_ok=True)
    comparison_rows = []

    for k in CLUSTER_COUNTS:
        # Keep model settings fixed so the only difference is the cluster count.
        model = KMeans(n_clusters=k, random_state=42, n_init=10)
        labels = model.fit_predict(X_scaled)
        label_column = f"Cluster_k{k}"

        # Save row-level cluster assignments with identifying Ward and Category.
        assignments = features[["Ward Name", "Category"]].copy()
        assignments[label_column] = labels
        assignments.to_csv(
            OUTPUT_DIR / f"cluster_assignments_k{k}.csv", index=False
        )

        # Profile clusters using the original, untransformed feature values.
        profiles = features.assign(**{label_column: labels})
        mean_profile = profiles.groupby(label_column)[PROFILE_FEATURES].mean()
        median_profile = profiles.groupby(label_column)[PROFILE_FEATURES].median()
        mean_profile.to_csv(OUTPUT_DIR / f"cluster_means_k{k}.csv")
        median_profile.to_csv(OUTPUT_DIR / f"cluster_medians_k{k}.csv")

        # Report counts and percentages, ordered by cluster label.
        sizes = pd.Series(labels).value_counts().sort_index()
        size_table = pd.DataFrame(
            {
                "Cluster": sizes.index,
                "Size": sizes.values,
                "Percentage": sizes.values / len(labels) * 100,
            }
        )
        size_table.to_csv(OUTPUT_DIR / f"cluster_sizes_k{k}.csv", index=False)

        # Save a separate PCA view for each clustering solution.
        plt.figure(figsize=(9, 7))
        scatter = plt.scatter(
            X_pca[:, 0],
            X_pca[:, 1],
            c=labels,
            cmap="tab10",
            s=14,
            alpha=0.65,
        )
        plt.xlabel(f"PC1 ({variance[0] * 100:.1f}% variance)")
        plt.ylabel(f"PC2 ({variance[1] * 100:.1f}% variance)")
        plt.title(f"CivicSetu K-Means Clusters (k={k}) — PCA Projection")
        colorbar = plt.colorbar(scatter, ticks=range(k))
        colorbar.set_label("Cluster")
        colorbar.set_ticklabels(range(k))
        plt.tight_layout()
        plt.savefig(OUTPUT_DIR / f"kmeans_pca_k{k}.png", dpi=300)
        plt.close()

        # Calculate separation metrics in the full four-feature scaled space.
        comparison_rows.append(
            {
                "Clusters": k,
                "Silhouette Score": silhouette_score(
                    X_scaled, labels, sample_size=2000, random_state=42
                ),
                "Davies-Bouldin Index": davies_bouldin_score(X_scaled, labels),
                "Calinski-Harabasz Score": calinski_harabasz_score(
                    X_scaled, labels
                ),
            }
        )

        print(f"\nK-Means k={k}: cluster sizes and percentages")
        print(size_table.round(2).to_string(index=False))
        print(f"\nK-Means k={k}: mean profile (original feature units)")
        print(mean_profile.round(3).to_string())
        print(f"\nK-Means k={k}: median profile (original feature units)")
        print(median_profile.round(3).to_string())

    # Save and print the direct model comparison for this same feature matrix.
    comparison = pd.DataFrame(comparison_rows)
    comparison.to_csv(OUTPUT_DIR / "kmeans_solution_comparison.csv", index=False)
    print("\nSeparation metrics (calculated on the full scaled feature space):")
    print(comparison.round(4).to_string(index=False))
    print(f"\nSaved assignments, profiles, sizes, metrics, and plots to: {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
