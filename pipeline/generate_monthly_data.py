
import pandas as pd
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
INPUT_FILE = BASE_DIR / "data" / "civicsetu_cleaned_data.csv"
OUTPUT_FILE = BASE_DIR / "pipeline" / "monthly_recurrence_data.csv"

print("Loading cleaned grievance data...")
df = pd.read_csv(INPUT_FILE)

df["Grievance Date"] = pd.to_datetime(
    df["Grievance Date"], dayfirst=True, errors="coerce"
)

df = df.dropna(subset=["Grievance Date", "Ward Name", "Category"])

df["Month"] = df["Grievance Date"].dt.to_period("M").astype(str)

print("Aggregating monthly complaints...")

monthly = (
    df.groupby(["Ward Name", "Category", "Month"])
    .size()
    .reset_index(name="Monthly Complaints")
)

monthly.to_csv(OUTPUT_FILE, index=False)

print("\nMonthly aggregation completed!")
print("Total monthly records:", len(monthly))
print("Unique ward-category pairs:", monthly.groupby(["Ward Name", "Category"]).ngroups)
print("Date range:", monthly["Month"].min(), "to", monthly["Month"].max())
print("Saved to:", OUTPUT_FILE)
