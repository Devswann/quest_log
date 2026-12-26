import assert from "node:assert/strict";
import { test } from "node:test";
import { offeredUpdate } from "../src/lib/updates.ts";

test("only a higher Android version is offered", () => {
  const details = { version: "1.10.0" };
  assert.deepEqual(offeredUpdate(details, 10999), { version: "1.10.0", code: 11000 });
  assert.equal(offeredUpdate(details, 11000), null);
  assert.equal(offeredUpdate(details, 11001), null);
});

test("garbled update details are ignored", () => {
  for (const details of [null, [], "2.0.0", {}, { version: 123 }, { version: ["2.0.0"] },
    { version: "1.100.0" }, { version: "2.0.01" }, { version: "2.0" }, { version: "2.0.0/.." },
    { version: "999999.0.0" }, { version: "2.0.0-beta" }]) {
    assert.equal(offeredUpdate(details, 1), null);
  }
});
