import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { issueShareGiftProof, verifyShareGiftProof } from "../api/_lib/purchaseProof.js";

const secret = "local-test-secret-123456789";
const now = () => new Date("2026-12-24T00:00:00.000Z");

test("Christmas share proofs require the Christmas product and share option", () => {
  const issued = issueShareGiftProof({
    secret,
    now,
    binding: {
      websiteId: "creative-lab",
      orderId: "CL-XMAS-SHARE-1",
      productId: "christmas-magic-3d",
      version: "1.0.0",
      amountPaise: 500,
      currency: "INR",
      purchaseOption: "share_gift",
      personalization: {
        recipientName: "आरव",
        senderName: "Chandan 🎄",
        message: "शुभ क्रिसमस! ✨",
        theme: "winter",
        musicTrack: "jingle",
      },
    },
  });
  const proof = verifyShareGiftProof({ secret, shareProof: issued.purchaseProof, websiteId: "creative-lab", orderId: "CL-XMAS-SHARE-1", now });
  assert.equal(proof.productId, "christmas-magic-3d");
  assert.equal(proof.purchaseOption, "share_gift");
  assert.equal(proof.amountPaise, 500);
  assert.equal(proof.theme, "winter");
  assert.equal(proof.musicTrack, "jingle");
  assert.equal(proof.recipientName, "आरव");
});

test("Christmas bridge validates origin, schema, size and excludes secrets/photos", async () => {
  const bridge = await readFile(new URL("../public/lab-previews/christmas-magic-3d/christmas-gift-bridge.js", import.meta.url), "utf8");
  assert.match(bridge, /event\.source === window\.parent/);
  assert.match(bridge, /event\.origin === parentOrigin/);
  assert.match(bridge, /CHRISTMAS_GIFT_CUSTOMIZE/);
  assert.match(bridge, /Object\.keys\(payload\)/);
  assert.match(bridge, /maxBytes = 4096/);
  assert.doesNotMatch(bridge, /purchaseProof|recoveryProof|accessToken|photoDataUrl/);
});

test("legacy hash sharing remains separate from the paid gift route", async () => {
  const bridge = await readFile(new URL("../public/lab-previews/christmas-magic-3d/christmas-gift-bridge.js", import.meta.url), "utf8");
  assert.match(bridge, /#card=/);
  assert.match(bridge, /CHRISTMAS_GIFT_READY/);
  assert.match(bridge, /CHRISTMAS_GIFT_CUSTOMIZED/);
  assert.match(bridge, /CHRISTMAS_EXPORT_AUTHORIZED/);
});
