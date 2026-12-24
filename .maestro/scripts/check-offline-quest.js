// Fails the test unless the server holds "Offline test quest", completed.
// Runs on the PC; HOST_SERVER and TOKEN come from scripts/android-ui-tests.mjs.
const response = http.get(HOST_SERVER + "/api/v1/export", {
  headers: { Authorization: "Bearer " + TOKEN },
});
if (!response.ok) throw new Error("Export failed with status " + response.status);
const quest = json(response.body).quests.find(q => q.questName === "Offline test quest");
if (!quest) throw new Error("The offline quest never reached the server");
if (!quest.isComplete) throw new Error("The offline quest reached the server but not its completion");
