
const mongoose = require("mongoose");
const csv = require("csv-parser");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const connectDB = require("../config/db");
const MonthlyRecurrence = require("../models/MonthlyRecurrence");

const FILE_PATH = path.join(
  __dirname,
  "../../pipeline/monthly_recurrence_data.csv"
);

const importMonthlyData = async () => {
  try {
    await connectDB();

    console.log("Reading monthly recurrence CSV...");

    const records = [];

    await new Promise((resolve, reject) => {
      fs.createReadStream(FILE_PATH)
        .pipe(csv())
        .on("data", (row) => {
          records.push({
            "Ward Name": row["Ward Name"],
            Category: row.Category,
            Month: row.Month,
            "Monthly Complaints": Number(row["Monthly Complaints"])
          });
        })
        .on("end", resolve)
        .on("error", reject);
    });

    console.log("Monthly records found:", records.length);
    console.log("Importing into MongoDB...");

    const batchSize = 1000;
    let imported = 0;

    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);

      await MonthlyRecurrence.bulkWrite(
        batch.map((record) => ({
          updateOne: {
            filter: {
              "Ward Name": record["Ward Name"],
              Category: record.Category,
              Month: record.Month
            },
            update: { $set: record },
            upsert: true
          }
        })),
        { ordered: false }
      );

      imported += batch.length;
      console.log(`Processed ${imported}/${records.length}`);
    }

    console.log("\nMonthly data import completed!");
  } catch (error) {
    console.error("Import failed:", error);
  } finally {
    await mongoose.disconnect();
    console.log("MongoDB connection closed.");
  }
};

importMonthlyData();
