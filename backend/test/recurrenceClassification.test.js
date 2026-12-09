const test = require("node:test");
const assert = require("node:assert/strict");
const { classifyRecurrence } = require("../utils/recurrenceClassification");

test("ten complaints across only two active months are not recurring", () => {
  assert.deepEqual(classifyRecurrence(10, 2, 8), {
    classification: "Historical Match",
    complaintCountMet: true,
    activeMonthsMet: false,
  });
});

test("nine complaints across three active months are not recurring", () => {
  assert.deepEqual(classifyRecurrence(9, 3, 8), {
    classification: "Historical Match",
    complaintCountMet: false,
    activeMonthsMet: true,
  });
});

test("ten complaints across three active months are recurring", () => {
  assert.deepEqual(classifyRecurrence(10, 3, 9), {
    classification: "Recurring",
    complaintCountMet: true,
    activeMonthsMet: true,
  });
});

test("a pattern with no earlier matching complaints is new", () => {
  assert.deepEqual(classifyRecurrence(1, 1, 0), {
    classification: "New Pattern",
    complaintCountMet: false,
    activeMonthsMet: false,
  });
});
