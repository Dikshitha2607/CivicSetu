import pandas as pd
import numpy as np
df = pd.read_csv('civicsetu_cleaned_data.csv', parse_dates=['Grievance Date'])
#print("Total records in cleaned dataset:", len(df))
# Monthly aggregation
monthly = (
    df.groupby(['Ward Name', 'Category', 'Year-Month'])
    .size()
    .reset_index(name='Complaint Count')
)

print("Monthly combinations:", len(monthly))
print("Unique ward-category pairs:",
      monthly.groupby(['Ward Name', 'Category']).ngroups)

monthly['Year-Month'] = pd.PeriodIndex(monthly['Year-Month'].astype(str),freq='M')
all_months = pd.period_range( monthly['Year-Month'].min(),monthly['Year-Month'].max(),freq='M')


results = []

for (ward, category), group in monthly.groupby(['Ward Name', 'Category']):
    first_month = group['Year-Month'].min()
    last_month = group['Year-Month'].max()

    # Create a timeline specific to this ward-category pair
    pair_months = pd.period_range(first_month, last_month, freq='M')
    span_months = len(pair_months)

    counts = group.set_index('Year-Month')['Complaint Count'].reindex(pair_months, fill_value=0)
    active = counts > 0
    active_months = int(active.sum())

    # Count separate active periods
    active_runs = int((active & ~active.shift(1, fill_value=False)).sum())

    # Calculate longest consecutive active period
    run_lengths = []
    current_run = 0

    for value in active:
        if value:
            current_run += 1
        else:
            if current_run:
                run_lengths.append(current_run)
            current_run = 0

    if current_run:
        run_lengths.append(current_run)

    results.append({
        'Ward Name': ward,
        'Category': category,
        'Total Complaints': int(counts.sum()),
        'Active Months': active_months,
        'Observed Span Months': span_months,
        'Active Runs': active_runs,
        'Inactive Gap Months': int((~active).sum()),
        'Longest Consecutive Months': max(run_lengths, default=0),
        'Maximum Monthly Complaints': int(counts.max()),
        'Average Complaints per Active Month': round(counts[active].mean(), 2),
        'Active Ratio': round(active_months / span_months, 3)
    })

features = pd.DataFrame(results)
features.to_csv('recurrence_features.csv', index=False)

print(features.describe().round(2))
print("\nFeature extraction completed.")

print("\nActive month distribution:")
print(features['Active Months'].describe())

print("\nActive runs distribution:")
print(features['Active Runs'].value_counts().sort_index())

print("\nLongest consecutive activity:")
print(features['Longest Consecutive Months'].value_counts().sort_index())

print("\nFeature extraction completed.")
print("\nFeature columns:")
print(features.columns.tolist())

print("\nComplete feature statistics:")
print(features.describe().round(2))

print("\nRandom sample:")
print(features[['Ward Name', 'Category', 'Active Months', 'Observed Span Months',
                'Active Runs', 'Inactive Gap Months', 'Longest Consecutive Months',
                'Active Ratio']].sample(10, random_state=42).to_string(index=False))

print("\nInvalid rows:", (features['Observed Span Months'] !=
      features['Active Months'] + features['Inactive Gap Months']).sum())


# Check feature skewness
numeric_features = features.select_dtypes(include='number')

print("\nFeature skewness:")
print(numeric_features.skew().round(2).sort_values(ascending=False))

# Check feature correlations
correlation = numeric_features.corr(method='spearman')

print("\nHighly correlated feature pairs:")
for i in range(len(correlation.columns)):
    for j in range(i + 1, len(correlation.columns)):
        value = correlation.iloc[i, j]
        if abs(value) >= 0.85:
            print(f"{correlation.columns[i]} <-> {correlation.columns[j]}: {value:.3f}")

dataset_months = len(all_months)
features['Full Period Active Ratio'] = (features['Active Months'] / dataset_months).round(3)

print("\nActive ratio comparison:")
print(features[['Active Months', 'Observed Span Months','Active Ratio', 'Full Period Active Ratio']].describe().round(3))

from sklearn.preprocessing import StandardScaler

# Select clustering features
clustering_features = [
    'Average Complaints per Active Month',
    'Full Period Active Ratio',
    'Active Runs',
    'Longest Consecutive Months'
]

X = features[clustering_features].copy()

# Reduce skewness in count-based features
log_features = [
    'Average Complaints per Active Month',
    'Active Runs',
    'Longest Consecutive Months'
]

X[log_features] = np.log1p(X[log_features])

# Standardize features
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X)

print("\nClustering dataset shape:", X_scaled.shape)
print("\nScaled feature means:", X_scaled.mean(axis=0).round(3))
print("Scaled feature standard deviations:", X_scaled.std(axis=0).round(3))

print("\nMissing values:", X.isnull().sum().sum())
print("Infinite values:", np.isinf(X.to_numpy()).sum())
