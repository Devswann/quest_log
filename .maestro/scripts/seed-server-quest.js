// Adds a quest to the server as if another device had synced it.
// Runs on the PC; HOST_SERVER and TOKEN come from scripts/android-ui-tests.mjs.
const now = new Date().toISOString();
const response = http.post(HOST_SERVER + "/api/v1/sync", {
  headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" },
  body: JSON.stringify({
    since: 0,
    changes: [{
      id: "maestro-" + Date.now(),
      questName: "Quest from another device",
      description: "",
      section: "Testing",
      icon: "📜",
      isComplete: false,
      objectives: [],
      dueDate: null,
      priority: "normal",
      difficulty: null,
      isArchived: false,
      recurrence: "none",
      nextOccurrenceId: null,
      createdAt: now,
      updatedAt: now,
      importedAt: null,
    }],
  }),
});
if (!response.ok) throw new Error("Seeding failed with status " + response.status + ": " + response.body);
const result = json(response.body);
if (result.ignored && result.ignored.length) throw new Error("The server ignored the seeded quest");
