import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Readable, Writable } from "node:stream";
import { test } from "node:test";

const repoFile = (relative) => readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");

const { LEGAL_CONFIG, getLegalBlockers, isLegalProductionReady } = await import("../src/lab/lib/legalConfig.js");
const { validateCheckoutBody } = await import("../api/_lib/paymentHttp.js");

test("legal config reflects verified implementation facts", () => {
  assert.equal(LEGAL_CONFIG.brandName, "Creative Lab");
  assert.equal(LEGAL_CONFIG.policyVersion, "1.0");
  assert.equal(LEGAL_CONFIG.shareLinkValidityDays, 90);
  assert.equal(LEGAL_CONFIG.downloadTokenMinutes, 15);
  assert.equal(LEGAL_CONFIG.recoveryCodeValidityDays, 365);
  assert.equal(LEGAL_CONFIG.paymentProvider, "Cashfree Payments");
  assert.deepEqual(LEGAL_CONFIG.paymentMethodsInCode, ["UPI"]);
  assert.ok(LEGAL_CONFIG.supportEmail.includes("@"));
  assert.equal(LEGAL_CONFIG.businessName, "Chandan Kumar");
  assert.equal(LEGAL_CONFIG.ownerEmail, "chandan32005c@gmail.com");
  assert.equal(LEGAL_CONFIG.businessPhone, null);
});

test("production readiness is blocked until owner-supplied legal fields are completed", () => {
  assert.equal(isLegalProductionReady(), false);
  const blockerKeys = getLegalBlockers().map((b) => b.key);
  for (const key of ["businessAddress", "grievanceOfficerName", "supportHours", "policyEffectiveDate", "taxInformation", "refundTimelineNote"]) {
    assert.ok(blockerKeys.includes(key), `expected blocker: ${key}`);
  }
});

test("all seven required legal pages and the license page exist in LegalPage", () => {
  const page = repoFile("src/pages/LegalPage.jsx");
  for (const slug of ["about", "contact", "privacy", "terms", "refunds", "delivery", "payment-support", "license"]) {
    assert.ok(page.includes(`"${slug}":`) || page.includes(`"${slug}"`), `missing legal page slug ${slug}`);
  }
  assert.ok(page.includes("legalValueOrPlaceholder"), "pages must render owner placeholders from config");
  assert.ok(page.includes("Recover Purchase"), "payment support must expose functional recovery");
  assert.ok(page.includes("Never share OTPs"), "payment support must carry security warnings");
  assert.ok(!page.includes("9304335185000"), "must not invent contact details");
});

test("footer links all seven required pages with exact labels", () => {
  const footer = repoFile("src/components/Footer.jsx");
  for (const [slug, label] of [
    ["about", "About Us"],
    ["contact", "Contact Us"],
    ["privacy", "Privacy Policy"],
    ["terms", "Terms & Conditions"],
    ["refunds", "Refund Policy"],
    ["delivery", "Delivery Policy"],
    ["payment-support", "Payment Support"],
  ]) {
    assert.ok(footer.includes(`slug: "${slug}"`) && footer.includes(`label: "${label}"`), `missing footer link ${label}`);
  }
  assert.ok(footer.includes("pathname.startsWith(\"/lab/\")"), "legal links must only show in Creative Lab routes");
  assert.ok(footer.includes("pathname.startsWith(\"/legal/\")"), "legal links must remain visible on legal pages");
  assert.ok(footer.includes("{showLegalLinks && ("), "legal nav must be conditionally rendered");
});

test("checkout consent UI is present, unchecked by default, and records policy version", () => {
  const details = repoFile("src/pages/ProductDetails.jsx");
  assert.ok(details.includes("id='legal-consent'"));
  assert.ok(details.includes("useState(false)"));
  assert.ok(details.includes("I have reviewed and agree to the"));
  assert.ok(details.includes("LEGAL_CONFIG.policyVersion"));
  assert.ok(details.includes("No additional taxes added at checkout"));
  assert.ok(details.includes("legalConsent"));
  const legacy = repoFile("src/pages/LabCheckout.jsx");
  assert.ok(legacy.includes("legalConsent"));
  assert.ok(legacy.includes("id='legal-consent-lab'"));
});

test("validateCheckoutBody accepts valid consent and preserves legacy requests without consent", () => {
  const base = {
    productId: "eternal-rose",
    customerName: "Legal Tester",
    customerEmail: "legal@example.com",
    idempotencyKey: "legal-consent-test-1234",
    purchaseOption: "share_gift",
  };
  const without = validateCheckoutBody({ ...base });
  assert.equal(without.legalConsent, undefined);

  const withConsent = validateCheckoutBody({
    ...base,
    legalConsent: { policyVersion: "1.0", acceptedAt: new Date().toISOString() },
  });
  assert.equal(withConsent.legalConsent.policyVersion, "1.0");
  assert.ok(!Number.isNaN(Date.parse(withConsent.legalConsent.acceptedAt)));
});

test("validateCheckoutBody rejects tampered consent timestamps and versions", () => {
  const base = {
    productId: "eternal-rose",
    customerName: "Legal Tester",
    customerEmail: "legal@example.com",
    idempotencyKey: "legal-consent-test-5678",
    purchaseOption: "share_gift",
  };
  assert.throws(() =>
    validateCheckoutBody({ ...base, legalConsent: { policyVersion: "1.0", acceptedAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() } })
  );
  assert.throws(() =>
    validateCheckoutBody({ ...base, legalConsent: { policyVersion: "bad version!!", acceptedAt: new Date().toISOString() } })
  );
  assert.throws(() =>
    validateCheckoutBody({ ...base, legalConsent: { policyVersion: "1.0", acceptedAt: new Date().toISOString(), extra: true } })
  );
  assert.throws(() =>
    validateCheckoutBody({ ...base, legalConsent: { policyVersion: "1.0", acceptedAt: "not-a-date" } })
  );
});

process.env.LAB_PAYMENT_MODE = "mock";
process.env.LAB_PAYMENTS_ENABLED = "false";
process.env.LAB_LOCAL_TEST_PRODUCTS = "eternal-rose";
process.env.LAB_STORAGE_MODE = "local";
process.env.LAB_LOCAL_STORAGE_ROOT = "release";
process.env.DOWNLOAD_TOKEN_SECRET = "legal-pages-test-download-secret-0123456789";
process.env.PURCHASE_PROOF_SECRET = "legal-pages-test-purchase-proof-secret";
process.env.SITE_ORIGIN = "http://localhost:5173";
delete process.env.NODE_ENV;
delete process.env.VERCEL_ENV;

const checkoutHandler = (await import("../api/lab/checkout.js")).default;

let ipCounter = 0;
const invoke = async (body) => {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = "POST";
  req.headers = { origin: "http://localhost:5173", "x-forwarded-for": `198.51.102.${(ipCounter += 1)}` };
  const chunks = [];
  const res = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(Buffer.from(chunk));
      callback();
    },
  });
  res.statusCode = null;
  res.headers = {};
  res.setHeader = (key, value) => {
    res.headers[key.toLowerCase()] = value;
  };
  await checkoutHandler(req, res);
  await new Promise((resolve) => setTimeout(resolve, 30));
  return { statusCode: res.statusCode, body: Buffer.concat(chunks).toString("utf8") };
};

test("checkout with valid legal consent succeeds in mock mode", async () => {
  const res = await invoke({
    productId: "eternal-rose",
    customerName: "Legal Tester",
    customerEmail: "legal@example.com",
    idempotencyKey: `legal-consent-${Date.now()}`,
    purchaseOption: "share_gift",
    amountPaise: 500,
    legalConsent: { policyVersion: "1.0", acceptedAt: new Date().toISOString() },
  });
  assert.equal(res.statusCode, 201, res.body);
});

test("checkout with tampered consent timestamp is rejected", async () => {
  const res = await invoke({
    productId: "eternal-rose",
    customerName: "Legal Tester",
    customerEmail: "legal@example.com",
    idempotencyKey: `legal-consent-bad-${Date.now()}`,
    purchaseOption: "share_gift",
    amountPaise: 500,
    legalConsent: { policyVersion: "1.0", acceptedAt: new Date(Date.now() + 3600_000).toISOString() },
  });
  assert.equal(res.statusCode, 400, res.body);
});
