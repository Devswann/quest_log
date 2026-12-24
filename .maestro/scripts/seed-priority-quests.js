// Adds one high and one low priority quest to the server.
// Runs on the PC; HOST_SERVER and TOKEN come from scripts/android-ui-tests.mjs.
const now = new Date().toISOString();
const changes = ["High", "Low"].map(name => ({
  id: "priority-" + name,
  questName: name + " priority quest",
  description: "",
  section: "Testing",
  isComplete: false,
  priority: name.toLowerCase(),
  createdAt: now,
  updatedAt: now,
}));
const response = http.post(HOST_SERVER + "/api/v1/sync", {
  headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" },
  body: JSON.stringify({ since: 0, changes: changes }),
});
if (!response.ok) throw new Error("Seeding failed with status " + response.status + ": " + response.body);
