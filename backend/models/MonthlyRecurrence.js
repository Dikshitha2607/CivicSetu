
const mongoose = require("mongoose");

const monthlyRecurrenceSchema = new mongoose.Schema(
  {
    "Ward Name": { type: String, required: true },
    Category: { type: String, required: true },
    Month: { type: String, required: true },
    "Monthly Complaints": {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isInteger
    }
  },
  { collection: "monthlyrecurrences" }
);

monthlyRecurrenceSchema.index(
  { "Ward Name": 1, Category: 1, Month: 1 },
  { unique: true }
);

monthlyRecurrenceSchema.index({ Month: 1 });

module.exports = mongoose.model(
  "MonthlyRecurrence",
  monthlyRecurrenceSchema
);
