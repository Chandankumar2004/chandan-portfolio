# Phase 12B Remaining Legal Fields

Dependency remediation does not resolve the legal configuration gate. The seven owner/legal values remain intentionally unfilled and must come from the owner; they were not invented or added.

The required fields in `src/lab/lib/legalConfig.js` are:

1. `businessName` — the legal/proprietor display name.
2. `businessAddress` — complete mailing/business address.
3. `contactEmail` — monitored legal/contact email.
4. `contactPhone` — monitored phone number.
5. `grievanceOfficerName` — named grievance contact.
6. `grievanceOfficerEmail` — grievance contact email.
7. `effectiveDate` — policy effective date in the configured ISO/date format.

These values appear in the Privacy, Terms, Refund, and related legal pages according to the existing configuration. Phase 12B leaves legal readiness **NOT READY** until accurate owner-provided values are supplied and reviewed.

