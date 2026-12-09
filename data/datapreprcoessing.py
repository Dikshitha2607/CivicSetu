import pandas as pd

# Load original dataset
df = pd.read_csv('citizen-grievances.csv', dtype={'Complaint ID': 'string'})

print("Original records:", len(df))

# Preserve original date values for auditing
df['Grievance Date Original'] = df['Grievance Date']

# Convert dates using the original dataset format
df['Grievance Date'] = pd.to_datetime(df['Grievance Date Original'],format='%d-%m-%Y %H:%M',errors='coerce')

# Identify missing and suspicious dates
invalid_dates = ( df['Grievance Date'].isna() |df['Grievance Date'].dt.year.isin([1900, 2048]))

# Save excluded records separately for data-quality documentation
excluded_df = df[invalid_dates].copy()
excluded_df.to_csv('excluded_date_records.csv', index=False)

# Retain records with usable dates
clean_df = df[~invalid_dates].copy()

# Clean text columns without changing original category meaning
text_columns = ['Category', 'Sub Category', 'Zone Name', 'Ward Name','Grievance Mode', 'Grievance Status']

for col in text_columns:
    clean_df[col] = clean_df[col].astype('string').str.strip()

# Remove rows missing essential recurrence fields
recurrence_ready_df = clean_df.dropna(subset=['Grievance Date', 'Ward Name', 'Category']).copy()

# Create time-related columns
recurrence_ready_df['Year'] = recurrence_ready_df['Grievance Date'].dt.year
recurrence_ready_df['Month'] = recurrence_ready_df['Grievance Date'].dt.month
recurrence_ready_df['Year-Month'] = (recurrence_ready_df['Grievance Date'].dt.to_period('M').astype(str))

# Save processed dataset
recurrence_ready_df.to_csv('civicsetu_cleaned_data.csv', index=False)

# Summary
print("\nPreprocessing completed")
print("Original records:", len(df))
print("Excluded date records:", len(excluded_df))
print("Records missing ward/category:", len(clean_df) - len(recurrence_ready_df))
print("Final processed records:", len(recurrence_ready_df))
print("Unique wards:", recurrence_ready_df['Ward Name'].nunique())
print("Unique categories:", recurrence_ready_df['Category'].nunique())
print("Date range:", recurrence_ready_df['Grievance Date'].min(),
      "to", recurrence_ready_df['Grievance Date'].max())
print("\nSaved: civicsetu_cleaned_data.csv")
print("Saved: excluded_date_records.csv")

print("\nTop 20 wards:")
print(recurrence_ready_df['Ward Name'].value_counts().head(20))

print("\nTop 20 categories:")
print(recurrence_ready_df['Category'].value_counts().head(20))

print("\nWard names with leading/trailing whitespace:")
print(recurrence_ready_df[recurrence_ready_df['Ward Name'] != recurrence_ready_df['Ward Name'].str.strip()]['Ward Name'].unique())
