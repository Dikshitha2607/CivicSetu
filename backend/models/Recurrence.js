const mongoose = require("mongoose");

const recurrenceSchema = new mongoose.Schema(
  {
    "Ward Name": { type: String, required: true },
    Category: { type: String, required: true },
    "Total Complaints": {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    "Active Months": {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    "Observed Span Months": {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isInteger,
    },
    "Active Ratio": { type: Number, required: true, min: 0, max: 1 },
    "Active Runs": {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    "Longest Consecutive Months": {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    "Maximum Monthly Complaints": {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    "Average Complaints per Active Month": {
      type: Number,
      required: true,
      min: 0,
    },
    "Full Period Active Ratio": { type: Number, min: 0, max: 1 },
    Cluster: {
      type: Number,
      required: true,
      enum: [0, 1, 2, 3],
      validate: Number.isInteger,
    },
  },
  { collection: "recurrences" }
);

recurrenceSchema.index(
  { "Ward Name": 1, Category: 1 },
  { unique: true }
);
recurrenceSchema.index({ Category: 1 });
recurrenceSchema.index({ Cluster: 1 });

module.exports = mongoose.model("Recurrence", recurrenceSchema);
