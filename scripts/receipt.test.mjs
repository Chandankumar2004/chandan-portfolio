import assert from "node:assert/strict";
import { test } from "node:test";

import { buildReceiptText } from "../src/lab/lib/receipt.js";

test("receipt text includes the order ID and recovery code", () => {
  const text = buildReceiptText("CL-TEST-001", "recovery-code-123");
  assert.match(text, /Order ID: CL-TEST-001/);
  assert.match(text, /Recovery code: recovery-code-123/);
  assert.match(text, /Never share it publicly/);
});