const mongoose = require("mongoose");

const clusterSummarySchema = new mongoose.Schema(
  {
    Cluster: {
      type: Number,
      required: true,
      enum: [0, 1, 2, 3],
      validate: Number.isInteger,
    },
    "Cluster Size": {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isInteger,
    },
    Percentage: { type: Number, required: true, min: 0, max: 100 },
    "Mean Total Complaints": { type: Number, required: true, min: 0 },
    "Median Total Complaints": { type: Number, required: true, min: 0 },
    "Mean Active Ratio": { type: Number, required: true, min: 0, max: 1 },
    "Median Active Ratio": { type: Number, required: true, min: 0, max: 1 },
    "Mean Active Runs": { type: Number, required: true, min: 0 },
    "Median Active Runs": { type: Number, required: true, min: 0 },
    "Cluster Interpretation": { type: String },
  },
  { collection: "clustersummaries" }
);

clusterSummarySchema.index({ Cluster: 1 }, { unique: true });

module.exports = mongoose.model("ClusterSummary", clusterSummarySchema);
