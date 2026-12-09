const MIN_RECURRING_COMPLAINTS = 10;
const MIN_RECURRING_ACTIVE_MONTHS = 3;

function classifyRecurrence(totalComplaints, activeMonths, priorComplaints) {
  const complaintCountMet =
    totalComplaints >= MIN_RECURRING_COMPLAINTS;
  const activeMonthsMet =
    activeMonths >= MIN_RECURRING_ACTIVE_MONTHS;

  return {
    classification:
      complaintCountMet && activeMonthsMet
        ? "Recurring"
        : priorComplaints > 0
          ? "Historical Match"
          : "New Pattern",
    complaintCountMet,
    activeMonthsMet,
  };
}

module.exports = {
  MIN_RECURRING_COMPLAINTS,
  MIN_RECURRING_ACTIVE_MONTHS,
  classifyRecurrence,
};
