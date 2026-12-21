export const LEGAL_CONFIG = {
  brandName: "Creative Lab",
  businessName: "Chandan Kumar",
  legalOwnerName: "Chandan Kumar",
  legalOwnerNameConfirmed: true,
  businessAddress: null,
  correspondenceAddress: null,
  supportEmail: "chandan32005c@gmail.com",
  ownerEmail: "chandan32005c@gmail.com",
  businessPhone: null,
  whatsapp: null,
  grievanceOfficerName: null,
  grievanceContact: null,
  supportHours: null,
  expectedResponseTarget: null,
  domain: "https://chandan-portfolio-tau.vercel.app",
  paymentProvider: "Cashfree Payments",
  paymentMethodsInCode: ["UPI"],
  taxInformation: null,
  policyVersion: "1.0",
  policyEffectiveDate: null,
  shareLinkValidityDays: 90,
  downloadTokenMinutes: 15,
  paymentSessionMinutes: 30,
  purchaseProofDays: 30,
  recoveryCodeValidityDays: 365,
  refundTimelineNote: null,
};

export const REQUIRED_LEGAL_FIELDS = [
  { key: "legalOwnerNameConfirmed", label: "Legal proprietor name exactly as registered for business banking/Cashfree merchant records", ready: () => LEGAL_CONFIG.legalOwnerNameConfirmed === true },
  { key: "businessAddress", label: "Registered business address (required for e-commerce seller disclosures)", ready: () => Boolean(LEGAL_CONFIG.businessAddress) },
  { key: "grievanceOfficerName", label: "Grievance officer name and contact details", ready: () => Boolean(LEGAL_CONFIG.grievanceOfficerName && LEGAL_CONFIG.grievanceContact) },
  { key: "supportHours", label: "Support working hours and expected first-response target", ready: () => Boolean(LEGAL_CONFIG.supportHours && LEGAL_CONFIG.expectedResponseTarget) },
  { key: "policyEffectiveDate", label: "Policy effective date after legal review", ready: () => Boolean(LEGAL_CONFIG.policyEffectiveDate) },
  { key: "taxInformation", label: "Tax position (GST registration applicability and invoice wording)", ready: () => Boolean(LEGAL_CONFIG.taxInformation) },
  { key: "refundTimelineNote", label: "Verified refund credit timelines from Cashfree/banking partners", ready: () => Boolean(LEGAL_CONFIG.refundTimelineNote) },
];

export const getLegalBlockers = () => REQUIRED_LEGAL_FIELDS.filter((field) => !field.ready());

export const isLegalProductionReady = () => getLegalBlockers().length === 0;

export const OWNER_ACTION_TEXT = "[OWNER ACTION REQUIRED]";

export const legalValueOrPlaceholder = (value, placeholder = "To be confirmed by the business owner before production payments begin.") =>
  value && String(value).trim() ? String(value) : `${OWNER_ACTION_TEXT} ${placeholder}`;
