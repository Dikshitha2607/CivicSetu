import pandas as pd
import numpy as np
from sklearn.preprocessing import StandardScaler
from sklearn.cluster import KMeans, AgglomerativeClustering
from sklearn.mixture import GaussianMixture
from sklearn.metrics import silhouette_score, davies_bouldin_score, calinski_harabasz_score

features = pd.read_csv('recurrence_features.csv')

# Recalculate full-period activity ratio
dataset_months = 58
features['Full Period Active Ratio'] = (features['Active Months'] / dataset_months).round(3)

print("Feature dataset loaded successfully.")
print("Dataset shape:", features.shape)

print("\nUpdated features:")
print(features[['Ward Name', 'Category', 'Active Months','Full Period Active Ratio']].head(10).to_string(index=False))

clustering_features = ['Average Complaints per Active Month','Full Period Active Ratio','Active Runs','Longest Consecutive Months']

X = features[clustering_features].copy()

# Apply log transformation to reduce skewness
log_features = ['Average Complaints per Active Month','Active Runs','Longest Consecutive Months']
X[log_features] = np.log1p(X[log_features])

# Standardize features
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X)

print("\nClustering feature preparation:")
print("Feature matrix shape:", X_scaled.shape)
print("Missing values:", np.isnan(X_scaled).sum())
print("Infinite values:", np.isinf(X_scaled).sum())
print("Feature means:", X_scaled.mean(axis=0).round(3))
print("Feature standard deviations:", X_scaled.std(axis=0).round(3))

results = []
for k in range(2, 9):

    models = {
        'KMeans': KMeans(n_clusters=k, random_state=42, n_init=10),
        'Agglomerative': AgglomerativeClustering(n_clusters=k, linkage='ward'),
        'GMM': GaussianMixture(n_components=k, random_state=42, n_init=3, max_iter=300)
    }

    for name, model in models.items():

        if name == 'GMM':
            model.fit(X_scaled)
            labels = model.predict(X_scaled)
        else:
            labels = model.fit_predict(X_scaled)

        silhouette = silhouette_score(X_scaled, labels, sample_size=2000, random_state=42)
        db_score = davies_bouldin_score(X_scaled, labels)
        ch_score = calinski_harabasz_score(X_scaled, labels)

        cluster_sizes = pd.Series(labels).value_counts()

        results.append({
            'Model': name,
            'Clusters': k,
            'Silhouette Score': silhouette,
            'Davies-Bouldin Index': db_score,
            'Calinski-Harabasz Score': ch_score,
            'Smallest Cluster': int(cluster_sizes.min()),
            'Largest Cluster': int(cluster_sizes.max()),
            'Smallest Cluster %': round(cluster_sizes.min() / len(labels) * 100, 2),
            'Converged': model.converged_ if name == 'GMM' else 'N/A'})

        print(f"{name} | k={k} | "f"Silhouette={silhouette:.4f} | "f"DB={db_score:.4f} | CH={ch_score:.2f}")

comparison = pd.DataFrame(results)
comparison.to_csv('clustering_model_comparison.csv', index=False)

print("\nFINAL MODEL COMPARISON")
print(comparison.round(4).to_string(index=False))