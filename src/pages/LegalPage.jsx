import { useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FaArrowLeft, FaKey, FaTriangleExclamation, FaEnvelope, FaDownload } from "react-icons/fa6";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { LEGAL_CONFIG, getLegalBlockers, isLegalProductionReady, legalValueOrPlaceholder } from "../lab/lib/legalConfig";
import { loadLocalOrderAccess, savePurchaseProof } from "../lab/lib/localTestProducts";
import { requestDownload } from "../lab/lib/download";
import { applyNoIndex } from "../lab/lib/seo";
import { styles } from "../styles";

const C = LEGAL_CONFIG;
const shareValidity = `${C.shareLinkValidityDays} days`;
const recoveryValidity = `${C.recoveryCodeValidityDays} days`;

const PAGES = {
  about: {
    title: "About Us",
    intro:
      "Creative Lab is an independent digital studio section of this website, owned and operated by Chandan Kumar. We design and sell personalized digital gifts and interactive web experiences that customers can customize, gift, download as video, or purchase as editable source code.",
    sections: [
      {
        heading: "Our mission",
        body: "Our purpose is to make personalized digital gifting feel personal again: a recipient should receive an experience created for them by name — not a generic greeting. Every Creative Lab product is built to be experienced in the browser, customized before purchase, and delivered instantly as a digital product.",
      },
      {
        heading: "What we create",
        bullets: [
          "Personalized digital gifts with recipient names, sender names, personal messages and selectable colours or themes.",
          "Interactive 3D experiences rendered in your browser using WebGL (Three.js), including animated scenes and greeting experiences.",
          "Animated greeting cards and cinematic celebrations that can be shared through a private link.",
          "Personalized animated video downloads generated from the same live animation you preview.",
          "Editable source-code packages for customers who want to study, modify or build upon a creation.",
        ],
      },
      {
        heading: "Technologies we use",
        body: "Creative Lab products are built with modern web technologies — React for the storefront and Three.js/WebGL for real-time 3D animation. Previews, customization and video generation run in your browser on your device. Payments are processed by Cashfree Payments, a third-party payment provider; Creative Lab itself never handles card details, UPI PINs or OTPs.",
      },
      {
        heading: "How customization and purchase works",
        paragraphs: [
          "You start from a live preview of a creation and personalize it — names, a message, a colour theme and (where supported) portrait or landscape format. Your changes apply instantly to the actual animation.",
          "You then choose one purchase option: Share Gift (₹5), Download Video (₹10) or Download Source Code (₹29) for current products. Prices are always shown before payment and are confirmed by our server at checkout — the amount charged is the catalogue price for the option you selected.",
          "After payment, our server verifies the payment with the payment provider before unlocking your purchase. A share link is issued, a personalized video is generated in your browser, or the versioned source-code ZIP is delivered, depending on the option you bought. No account or registration is needed at any step.",
        ],
      },
      {
        heading: "A digital-only business",
        body: "Creative Lab sells digital products only. Nothing is printed, packaged or shipped, and there are no shipping charges or delivery addresses. Delivery is immediate after server-side payment verification, subject to the verification and generation times described in our Delivery Policy. If anything goes wrong, our purchase recovery system — using your order ID together with the recovery code from your receipt — restores your entitlement without a second charge.",
      },
      {
        heading: "Privacy and secure payments",
        body: "Payments are processed by Cashfree Payments, and only payment status and references return to us. Personalization details used in share links are encrypted inside the signed link itself; we do not run customer accounts or a customer database. You can read the full details in our Privacy Policy, and payment help is available on the Payment Support page.",
      },
      {
        heading: "Independent ownership",
        body: `Creative Lab is independently owned and operated by ${C.legalOwnerName}. Product and technology names mentioned on this site (such as Cashfree and Three.js) belong to their respective owners; Creative Lab is not endorsed by or affiliated with them. Open-source components such as Three.js remain under their own licences, which are included in purchased source-code packages.`,
      },
    ],
  },
  contact: {
    title: "Contact Us",
    intro:
      "Questions about an order, a download, a refund or a licence? This page lists every official support channel. Please include your order ID in every payment- or delivery-related message so we can verify your purchase quickly.",
    sections: [
      {
        heading: "Business and proprietor",
        bullets: [
          `Brand: ${C.brandName}`,
          `Legal proprietor name: ${legalValueOrPlaceholder(C.legalOwnerName)}`,
          `Owner email: ${legalValueOrPlaceholder(C.ownerEmail)}`,
          `Business / correspondence address: ${legalValueOrPlaceholder(C.businessAddress, "Registered business or correspondence address to be published by the owner before production payments begin.")}`,
          `Website: ${C.domain}`,
        ],
      },
      {
        heading: "Support contacts",
        bullets: [
          `Support email: ${C.supportEmail}`,
          `Business phone / WhatsApp: ${legalValueOrPlaceholder(C.businessPhone)}`,
          `Support hours: ${legalValueOrPlaceholder(C.supportHours, "Support working hours (days and timings, IST) to be confirmed by the owner.")}`,
          `Expected first-response target: ${legalValueOrPlaceholder(C.expectedResponseTarget, "A response-time target to be confirmed by the owner before it is published as a commitment.")}`,
        ],
      },
      {
        heading: "Grievance officer",
        body: `Privacy and consumer grievances may be sent to ${C.supportEmail} with the subject line "Grievance". ${legalValueOrPlaceholder(C.grievanceContact ? `${C.grievanceOfficerName}, ${C.grievanceContact}` : null, "The designated grievance officer's name and direct contact details must be published here by the owner before production payments begin.")} We acknowledge grievances promptly and work to resolve them within the timelines required by applicable Indian law.`,
      },
      {
        heading: "Payment-related support",
        paragraphs: [
          "For payment problems (money deducted but pending, duplicate payment, wrong amount, refund status), first check the Payment Support page, then email us with your order ID and transaction reference from Cashfree. Never pay again immediately if money was deducted and the payment still shows as pending — wait for the status to settle or contact us.",
          "We will never ask for your OTP, UPI PIN, card PIN, password or any payment credential. If anyone asks for these, it is not us — please report it to us.",
        ],
      },
      {
        heading: "Refund and delivery support",
        body: "Refund eligibility and process are explained in our Refund Policy; delivery steps, retry and recovery are explained in our Delivery Policy. To start either process, email us with your order ID, the product and option purchased, and a short description of the issue. Download problems can often be resolved instantly with Recover Purchase — an order ID alone is never enough; you also need the recovery code from your receipt.",
      },
      {
        heading: "Copyright complaints",
        body: `If you believe a Creative Lab personalized creation infringes your copyright, email ${C.supportEmail} with the subject "Copyright complaint", identifying the work, the URL or link concerned, and your evidence of ownership. We review complaints promptly and remove or restrict infringing personalized content where appropriate.`,
      },
      {
        heading: "Privacy requests",
        body: `To access, correct or delete personal information we hold in connection with an order, or to raise a privacy complaint, email ${C.supportEmail} with your order ID. We verify requests before acting on them and respond within the timelines required by the Digital Personal Data Protection Act, 2023 and other applicable law. See our Privacy Policy for details of what we hold and why.`,
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    intro:
      "This policy covers Chandan Kumar's portfolio and Creative Lab. It explains, in plain terms, what information is processed when you browse the site, send a portfolio enquiry, customize a product or make a purchase, where that information lives, and the choices you have. Creative Lab has no customer accounts and no separate customer database — but that does not mean no information is processed anywhere. This policy describes the actual systems used.",
    sections: [
      {
        heading: "Information we collect",
        bullets: [
          "Personalization you type in the browser: recipient name, sender name, personalized message, colour/theme and format choices.",
          "Your product and purchase-option selections, product version and the language/format preferences needed to deliver the right product.",
          "Order identifiers generated at checkout and payment transaction references returned by Cashfree Payments.",
          "Customer contact information required for payment (name, email and phone where required by the payment provider) — entered only for checkout.",
          "Portfolio contact-form information you choose to submit, including your name, email address and message.",
          "Technical information needed to run and secure the service: standard server/hosting logs (such as IP address, user agent and timestamps), rate-limiting records and error diagnostics generated by our serverless functions.",
        ],
      },
      {
        heading: "How information is used",
        bullets: [
          "Personalizing your digital gift (the animation you preview is generated on your device from your inputs).",
          "Processing purchases and verifying payments server-side with Cashfree before unlocking any paid feature.",
          "Generating shareable gift links, personalized videos and source-code downloads for verified purchases.",
          "Purchase recovery, so a verified buyer can restore their entitlement on another browser or device.",
          "Fraud prevention, abuse detection and rate limiting.",
          "Customer support, and meeting legal, accounting and tax obligations that apply to us.",
          "Responding to enquiries submitted through the portfolio contact form.",
        ],
      },
      {
        heading: "Where information is stored — our database-free architecture",
        paragraphs: [
          "Creative Lab does not operate customer accounts or a separate customer database. In practice, information is held in the following places:",
        ],
        bullets: [
          "Your browser's session storage, on your device only: the current order's access token, purchase proof, recovery credential and a copy of your personalization for the video-export step. Session storage is cleared when the browser tab/session ends. You also download a receipt file containing your order ID and recovery code — keep it safe.",
          "Cashfree Payments' systems: transaction records (amount, status, references) are retained by Cashfree in accordance with its own policies and applicable law. The Cashfree dashboard is the financial audit record of every transaction.",
          "Formspree's systems: portfolio contact-form submissions are delivered and processed through Formspree so we can receive and respond to your enquiry.",
          "Signed share links: for Share Gift purchases, your personalization is encrypted (AES-256-GCM) inside a cryptographically signed token that forms your gift link. The link itself is the storage — there is no server-side copy of your message on Creative Lab systems.",
          "Server and hosting logs: our hosting provider processes standard request logs for security and operation. Serverless functions keep only short-lived in-memory state (for example, paid orders in local testing); in production, durable transaction records live with Cashfree, not in a Creative Lab database.",
          "Download authorization tokens are short-lived (15 minutes) and are simply signed strings held by your browser during download.",
        ],
      },
      {
        heading: "Retention periods",
        bullets: [
          `Share gift links: valid for ${shareValidity} from issuance, then they stop working.`,
          `Recovery codes: valid for ${recoveryValidity} from purchase.`,
          "Purchase proofs (signed per-order authorizations): 30 days.",
          "Download tokens: 15 minutes (a fresh token can be issued while your purchase remains verified).",
          "Unpaid payment sessions expire after 30 minutes.",
          "Browser session storage: until your tab session ends.",
          "Payment transaction records at Cashfree and hosting logs: retained as required by Cashfree, the hosting provider and applicable Indian law (including tax and accounting record requirements).",
          "Portfolio contact enquiries: retained in Formspree and the receiving email account only as long as reasonably needed to respond, maintain business records or meet legal obligations.",
        ],
      },
      {
        heading: "Shared gifts and link visibility",
        paragraphs: [
          "A share link is a bearer credential: anyone who possesses a valid link can open the gift — no account or payment is needed by the recipient, and links can be forwarded. The personalized names and message inside a gift are encrypted within the signed link, but once the gift is opened they are visible on screen to whoever holds the link.",
          "Because links cannot be selectively revoked before they expire (our stateless design has no per-link server record to delete), please do not include confidential or sensitive personal information (such as passwords, financial details or private addresses) in gift messages. If a link is shared with the wrong person, it remains viewable until it expires after " + shareValidity + ".",
        ],
      },
      {
        heading: "Payment privacy",
        body: "Payments are processed entirely by Cashfree Payments. Card details, UPI credentials, PINs and OTPs are entered only on Cashfree's secure pages and are never seen, transmitted to, or stored by Creative Lab. We receive only the order amount, currency, payment status and transaction references needed to verify and support your purchase.",
      },
      {
        heading: "Cookies and similar technologies",
        body: "Order access details are kept in your browser's session storage on your device; they are not stored in advertising cookies. Our hosting provider may process standard technical requests to serve pages securely, and Cashfree may use its own technologies on its payment pages under Cashfree's policies. The site also loads the Google AdSense script. Google and its advertising partners may use cookies, local storage, device identifiers and similar technologies when advertising is enabled, subject to your consent choices and applicable law.",
      },
      {
        heading: "Google AdSense, advertising and consent",
        paragraphs: [
          "This site includes the Google AdSense script under publisher ID pub-9396544328184746 for site ownership verification and future advertising support. When the verification script loads, Google receives standard web-request information such as your IP address, browser user agent, referring page and timestamp. Auto Ads and visible ad placements are not currently enabled.",
          "When advertising is enabled, Google and its partners may process information such as your IP address, browser and device information, referring pages, approximate location and interactions with ads to deliver, measure and secure personalized or non-personalized advertising, prevent fraud and produce reporting. Google acts under its own privacy terms; more information is available at https://policies.google.com/technologies/ads and https://policies.google.com/privacy.",
          "Advertising-related consent signals default to denied on this site. Before live ads are enabled for visitors in regions where consent is required, including the EEA, United Kingdom and Switzerland, the site owner must configure a Google-certified consent management platform so visitors can accept, reject or manage advertising purposes. Until that is complete, live ads must remain disabled.",
        ],
      },
      {
        heading: "Service providers we share data with",
        bullets: [
          "Cashfree Payments — payment processing and transaction records.",
          "Formspree — receiving and processing portfolio contact-form submissions.",
          "Our website hosting provider — serving the site and processing request logs.",
          "Google AdSense and Google's advertising partners — ownership verification and, only after advertising is enabled with applicable consent controls, ad delivery, measurement, reporting and fraud prevention.",
          "We do not sell personal information. Other disclosures occur only as described in this policy, at your direction or where required by law.",
        ],
      },
      {
        heading: "Security",
        body: "We protect information with measures appropriate to this architecture: HTTPS everywhere, server-side price and payment verification (prices entered by a browser are never trusted), HMAC-signed and expiring tokens for downloads, encrypted personalization inside share links, and rate limiting against abuse. No system can guarantee absolute security or confidentiality, and downloaded files on your own device are under your control.",
      },
      {
        heading: "Your rights",
        paragraphs: [
          "Subject to applicable law (including the Digital Personal Data Protection Act, 2023 and the Consumer Protection Act, 2019), you may request access to, correction of, or deletion of personal information associated with your order, and you may withdraw consent for optional processing. Some records (for example Cashfree transaction records) must be retained under legal and accounting obligations and cannot be deleted on request.",
          `To make a request or complaint, email ${C.supportEmail} with your order ID. We may ask you to verify the request with your recovery code before acting on it, so that another person cannot use your order ID alone to access your purchase information.`,
        ],
      },
      {
        heading: "Personalization involving another person",
        body: "When you personalize a gift with a recipient's name or a message about them, you are providing that person's information for the purpose of creating their gift. Please only do this where you have a lawful basis to do so (for example, the recipient expects the gift from you), and do not include sensitive personal information in messages. Recipients who did not consent to a gift may contact us at the email above.",
      },
      {
        heading: "Children's privacy",
        body: "Creative Lab products are intended for purchase by adults. A minor may use the service only with the consent and supervision of a parent or legal guardian, who is responsible for the purchase. We do not knowingly collect personal information directly from children purchasing on their own; if you believe a child has purchased without guardian consent, contact us and we will review the order under our Refund Policy.",
      },
      {
        heading: "Changes to this policy",
        body: "We may update this policy as the service, payment setup or law changes. Material changes will be reflected here with a new version number and date before they take effect for new purchases. Continued purchases after an update accept the updated policy.",
      },
    ],
  },
  terms: {
    title: "Terms & Conditions",
    intro:
      "These terms govern your purchase and use of digital products from Creative Lab. By purchasing, you agree to these terms together with our Privacy Policy, Refund Policy and Delivery Policy, which form part of this agreement.",
    sections: [
      {
        heading: "Eligibility and acceptance",
        paragraphs: [
          "You must be at least 18 years old, or purchase with the consent and supervision of a parent or legal guardian who accepts these terms on your behalf. By completing a purchase you confirm that the information you provide (including any name, email or phone required for payment) is accurate, and that you are authorized to use the payment method through Cashfree.",
          "If you do not agree to these terms, please do not purchase. Browsing previews without purchasing does not create a contract for a paid product.",
        ],
      },
      {
        heading: "Digital products, descriptions and previews",
        paragraphs: [
          "Creative Lab sells digital products only: personalized share-link experiences, personalized animated videos, and editable source-code packages. No physical goods are sold or shipped.",
          "Product pages describe each creation, its version, technologies and formats. Live previews show the actual animation with a watermark; previews are provided so you can judge the product before buying. Minor rendering differences may occur across devices and browsers (for example WebGL performance or colour), which are disclosed as technical limitations below.",
        ],
      },
      {
        heading: "Pricing, taxes and payment",
        paragraphs: [
          "All prices are shown in Indian Rupees (₹). The amount payable for an option is exactly the catalogue price displayed for that option (currently ₹5 for Share Gift, ₹10 for Download Video and ₹29 for Download Source Code where offered), confirmed by our server at checkout. No additional taxes or fees are added by this website at checkout; the amount shown before payment is the amount charged. Our tax position is recorded in the owner-approved legal configuration for this site.",
          "Payments are processed by Cashfree Payments. A purchase is complete only when payment is verified on our server from the provider's authoritative status — a payment screen alone does not unlock a product. Unpaid payment sessions expire after 30 minutes. Product availability, versions and prices may change for future purchases; completed purchases remain bound to the version and price at the time of purchase.",
        ],
      },
      {
        heading: "The three purchase options",
        bullets: [
          "Share Gift (₹5 where offered): unlocks the personalized sharing feature — a signed, encrypted gift link valid for " + shareValidity + " that the recipient can open without paying or creating an account. It does not include the source code, ownership of any intellectual property, or a video file.",
          "Download Video (₹10 where offered): unlocks generation of your personalized animated video in your browser and its download as an MP4 or WebM file, depending on what your browser's encoder supports. It does not include the editable source code. Generation takes 28 seconds (the animation's length) and depends on your device remaining on the export page.",
          "Download Source Code (₹29 where offered): unlocks download of the purchased version's editable source-code ZIP, licensed as described below. It does not transfer ownership of Creative Lab's intellectual property.",
        ],
      },
      {
        heading: "Source-code licence (summary)",
        paragraphs: [
          "Purchased source code is licensed to you under the Digital Product License published on this site, which applies to the product version you bought. In summary, subject to that licence, you may use and modify the purchased source code in your own projects, including commercial end products you create with it. You may not resell or redistribute the original source package (or a substantially unchanged copy) as a competing template or asset, publish it for redistribution, sublicense Creative Lab's proprietary assets, claim ownership of Creative Lab's original work, or remove legally required copyright/licence notices.",
          "Creative Lab's original code and artwork are proprietary. Third-party and open-source components included in a package (for example Three.js, licensed under the MIT licence) remain under their own licences, which permit broader rights than this summary and are included in the ZIP as notices. Nothing in our licence restricts rights granted to you directly by those open-source licences.",
        ],
      },
      {
        heading: "Your content and responsibilities",
        body: "You are responsible for the names, messages and other content you submit for personalization, and you must have the rights or permission needed to use them. Creative Lab does not claim ownership of your personal messages. You grant Creative Lab only the limited permission needed to process your inputs to generate and deliver the experience you purchased (including encrypting them into your share link where applicable). Unlawful, abusive, impersonating or infringing content must not be submitted.",
      },
      {
        heading: "Prohibited activities",
        bullets: [
          "Payment fraud, chargeback abuse, or manipulating payment verification in any way.",
          "Tampering with tokens, links or download authorizations, or attempting unauthorized access to another person's purchase.",
          "Automated abuse, scraping of protected packages, or attacks on the service.",
          "Using another person's personal information without a lawful basis, impersonation, or submitting illegal, abusive or infringing content.",
          "Redistributing purchased proprietary source packages, or removing copyright and attribution notices that must legally be kept.",
        ],
      },
      {
        heading: "Technical limitations",
        bullets: [
          "Products require a modern browser with JavaScript and WebGL for 3D previews; very old devices or browsers may render slowly or not at all.",
          "Personalized videos are generated by your browser's MediaRecorder encoder: MP4 is used where supported, otherwise WebM. Encoding capability, resolution and generation success depend on your device and browser.",
          "Share links expire " + shareValidity + " after issuance and cannot be individually revoked before expiry in our stateless design.",
          "Purchase recovery requires both your order ID and your recovery code (from your receipt). A lost recovery code cannot be recreated automatically; contact support instead (see Delivery Policy).",
          "An internet connection is required for purchase, verification, sharing and downloads. Service interruptions, provider outages or maintenance may temporarily affect availability.",
        ],
      },
      {
        heading: "Service availability and liability",
        paragraphs: [
          "We work to keep Creative Lab available, but we do not guarantee uninterrupted or error-free service. Payments depend on Cashfree and your bank/UPI provider; device and browser limitations are outside our control; and misuse of purchased content is your responsibility.",
          "Nothing in these terms excludes or limits liability that cannot legally be excluded or limited under Indian law, including statutory consumer rights and remedies. Subject to that, and to the extent permitted by law, Creative Lab is not liable for indirect or consequential losses arising from use of the service, and our aggregate liability for a purchase is limited to the amount you paid for that purchase. Force majeure events beyond our reasonable control (including provider outages, network failures or governmental action) excuse delay or non-performance while they last, without affecting your refund rights under our Refund Policy for undelivered products.",
        ],
      },
      {
        heading: "Complaints, governing law and jurisdiction",
        body: `We aim to resolve complaints quickly — please contact ${C.supportEmail} first with your order ID. These terms are governed by Indian law. Subject to mandatory consumer-protection rights (including your right to complain through statutory consumer channels wherever you are entitled to do so), disputes are subject to the jurisdiction of the competent courts applicable to the seller's place of business as recorded in the owner-approved legal configuration for this site.`,
      },
    ],
  },
  refunds: {
    title: "Refund Policy",
    intro:
      "Creative Lab sells digital products. This policy explains when a refund is available, when it generally is not, and exactly how to request one. It is not a blanket no-refund policy: if we charge you and cannot deliver what you bought, you will be made whole.",
    sections: [
      {
        heading: "When you will receive a refund",
        paragraphs: ["Subject to verification, you are entitled to a refund (or a corrected replacement, at your choice where feasible) if:"],
        bullets: [
          "You were charged successfully but the purchased product could not be delivered due to a fault on our side or our providers, and the problem cannot be resolved (for example after using Recover Purchase and support retry).",
          "The same order was charged more than once (duplicate successful payment).",
          "You were charged an incorrect amount.",
          "The wrong product or version was delivered.",
          "The delivered product has a material defect, or the purchased functionality is materially different from its description, and we cannot fix or replace it promptly.",
          "Any other situation where a refund is required under applicable Indian consumer law.",
        ],
      },
      {
        heading: "When refunds may not ordinarily be available",
        paragraphs: ["Because digital products are delivered immediately after verification, refunds may not ordinarily be available for:"],
        bullets: [
          "Change of mind after successful digital delivery (for example after downloading the source ZIP, generating the video, or receiving your share link).",
          "Dissatisfaction based solely on personal preference where the product matches its description and preview.",
          "Personalization details (names or message text) entered and confirmed by you that turn out to be wrong, where the delivered product faithfully used what you entered — contact us promptly and we will help where reasonably possible before delivery is finalized.",
          "Successful delivery of a functioning personalized video or share link, followed by a change of mind.",
        ],
      },
      {
        heading: "Nothing here limits statutory rights",
        body: "This policy does not remove any rights you have under the Consumer Protection Act, 2019 or other applicable law. A legitimate claim will not be rejected merely because a digital product was downloaded, where the claim falls within the situations above or the law otherwise requires a remedy.",
      },
      {
        heading: "How to request a refund",
        bullets: [
          `Email ${C.supportEmail} from (or referencing) the email used for payment, with your order ID, the Cashfree transaction reference if shown, the product and option purchased, and a short description of the issue.`,
          "We verify the payment status and delivery record for that order (an order ID alone is not authorization to act on an order — we verify against provider records and, where needed, your recovery code).",
          "Depending on the issue, we may offer re-delivery or correction first; if that cannot resolve it, we approve the refund.",
          "Approved refunds are returned to the original payment method through Cashfree. A verified refund cancels delivery eligibility for that order.",
        ],
      },
      {
        heading: "Refund timelines",
        body: legalValueOrPlaceholder(C.refundTimelineNote, "Verified refund timelines from Cashfree and banking partners must be published here by the owner. Until then: we initiate approved refunds promptly after approval through Cashfree to your original payment method, and the time for the amount to appear in your account depends on Cashfree and your bank/UPI provider. We will share the refund reference as soon as it is initiated so you can track it with your bank.") + " Keep your order ID and transaction reference until the refund completes.",
      },
      {
        heading: "Chargebacks and disputes",
        body: "If you believe a charge is incorrect, please contact us first so we can resolve it quickly. Nothing in this policy prevents you from disputing a charge with your bank or payment provider, but contacting us first usually resolves genuine errors faster and preserves your recovery options.",
      },
    ],
  },
  delivery: {
    title: "Delivery Policy",
    intro:
      "All Creative Lab products are digital. There is no physical shipping and there are no shipping charges. This policy explains exactly how each purchase option is delivered, what could delay it, and how to recover access if a download is interrupted.",
    sections: [
      {
        heading: "Share Gift — delivery steps",
        bullets: [
          "You complete payment through Cashfree and our server verifies it.",
          "A signed, encrypted personalized gift link is generated for your order and shown to you on the product page (copy it or share it by WhatsApp/native sharing).",
          "The recipient opens the link in any modern browser — no account and no further payment needed — and sees the personalized animation.",
          `The link remains valid for ${shareValidity} from issuance. Anyone possessing the link can open it, so share it only as intended; links cannot be individually revoked before expiry.`,
        ],
      },
      {
        heading: "Download Video — delivery steps",
        bullets: [
          "After server-side payment verification, you are taken to the video export page for your order.",
          "Your personalization is applied to the live animation and the video is generated in your browser in real time (28 seconds — the animation's length) using the MediaRecorder API. Keep the tab visible during generation; generation time depends on device performance.",
          "The file downloads when generation completes, as MP4 where your browser supports MP4 recording, otherwise as WebM. Resolution depends on your screen/browser canvas size.",
          "If generation fails or is interrupted, you can retry the export for the same verified order without paying again; Recover Purchase also restores video export access (see below). Watermarks shown in free previews are removed in purchased exports.",
        ],
      },
      {
        heading: "Download Source Code — delivery steps",
        bullets: [
          "After server-side payment verification, a short-lived (15-minute) signed download authorization is issued and the versioned ZIP downloads in your browser.",
          "The ZIP contains the advertised source files for the purchased product version, its documentation (README/licence notices) and third-party notices for included open-source components.",
          "If the 15-minute window expires before you finish, return to the product page and use Recover Purchase (or retry from your order status) to obtain a fresh authorization while your purchase remains verified — no second charge.",
        ],
      },
      {
        heading: "Delivery timing and verification delays",
        body: "Delivery normally begins immediately after payment verification, but we do not guarantee instant delivery in every case: bank/UPI confirmation, Cashfree verification, network conditions and device performance can cause delays. If money was deducted and payment shows as pending, please do not pay again — check Payment Support and wait for the status to settle, or contact us with your order ID.",
      },
      {
        heading: "Failed downloads, expired tokens and recovery",
        paragraphs: [
          "Download tokens expire after 15 minutes and unpaid payment sessions after 30 minutes; both are designed limits, not lost purchases. While your purchase proof (30 days) or recovery code (365 days) remains valid, you can re-issue download authorization or restore your entitlement.",
          "To recover: on the product page choose Recover Purchase (or use Payment Support), enter your order ID together with the recovery code from your receipt, and we verify the purchase server-side and restore only the option you originally bought. An order ID alone never authorizes recovery.",
        ],
      },
      {
        heading: "Versions, lost recovery codes and interruptions",
        bullets: [
          "Your download is the version catalogue-listed at the time of purchase; release ZIPs for purchased versions are preserved so re-downloads deliver what you bought.",
          "If you lose your recovery code and receipt, we cannot recreate the code automatically. Contact support with your order ID and payment confirmation (transaction reference/email used at checkout) — we verify against Cashfree records and restore access manually where the purchase is confirmed.",
          "Service interruptions (hosting, payment provider or network issues) may temporarily delay delivery. If a verified purchase cannot be delivered and cannot be resolved, our Refund Policy remedies apply.",
        ],
      },
      {
        heading: "Your responsibilities",
        bullets: [
          "Download and back up purchased files promptly on a device you control; downloaded copies are yours to keep (subject to the licence).",
          "Keep your receipt (order ID + recovery code) private — anyone holding both can restore the purchase on their device.",
          "Use a browser and device capable of WebGL/video recording for video products, and maintain connectivity during checkout and downloads.",
        ],
      },
    ],
  },
  "payment-support": {
    title: "Payment Support",
    intro:
      "Payments on Creative Lab are processed by Cashfree Payments. This page helps you resolve the most common payment situations without paying twice. If money was deducted, do not pay again immediately while the payment status is still pending.",
    sections: [
      {
        heading: "Payment methods",
        body: `Creative Lab's Cashfree integration is currently configured to accept UPI payments. Any additional payment methods will be displayed by Cashfree at checkout only after they are enabled with the payment provider. Creative Lab never sees or stores your UPI PIN, card details, CVV or OTPs — those are entered only on Cashfree's secure pages.`,
      },
      {
        heading: "Payment succeeded but the product did not arrive",
        paragraphs: [
          "Wait a minute and refresh the product page — delivery unlocks only after our server verifies payment, which can lag the payment screen slightly. If it still does not unlock, use Recover Purchase below with your order ID and the recovery code from your receipt. Recovery re-verifies the payment server-side and restores only the option you bought, with no second charge.",
        ],
      },
      {
        heading: "Money deducted but payment pending",
        body: "Do not pay again right away. Deductions sometimes take time to settle: Cashfree and your bank/UPI app will finalize the status (success or failure). Check back after a few minutes using Recover Purchase / your order status. If it remains pending or fails after settlement, contact payment support with your order ID and transaction reference — a failed settlement is automatically returned by the payment provider to your source account.",
      },
      {
        heading: "Failed or cancelled payments",
        body: "If a payment fails or is cancelled, no purchase is granted and — where money was captured in error — it is returned to the source account by the provider. You may simply start again from the product page; an unpaid order expires after 30 minutes and charges nothing.",
      },
      {
        heading: "Duplicate payments and incorrect amounts",
        body: "Duplicate successful payments and incorrect-amount charges are refunded under our Refund Policy after verification. Email us with your order ID and transaction reference(s); please do not raise a chargeback before contacting us, as we can usually reverse a genuine duplicate faster.",
      },
      {
        heading: "Refund status",
        body: "Approved refunds are initiated to your original payment method through Cashfree, and we share the refund reference right away. The time to reflect in your account then depends on Cashfree and your bank. For eligibility and process, see our Refund Policy.",
      },
      {
        heading: "Verification delays and download retry",
        body: "Download authorizations last 15 minutes by design. If a download expires or fails, retry from the product page — retrying delivery of an already verified purchase never charges you again. If verification seems stuck for more than a few minutes after a successful payment, contact us with your order ID.",
      },
      {
        heading: "Security warnings",
        bullets: [
          "Never share OTPs, UPI PINs, card PINs, passwords or recovery codes with anyone claiming to be support. We will never ask for them.",
          "Keep your order ID and recovery code private — together they can restore your purchase on any device.",
          "An order ID alone never authorizes anyone (including us, without verification) to access or re-deliver a purchase.",
          "Using this page does not remove your right to dispute a genuine charge with your bank or payment provider.",
        ],
      },
    ],
  },
  license: {
    title: "Digital Product License",
    intro:
      "This is the standard licence offered with Creative Lab source-code purchases. Individual product pages may state additional or different terms, which prevail for that product. The licence applies to the product version you purchased.",
    sections: [
      {
        heading: "What you may do",
        body: "Use the purchased source code in personal and commercial projects, modify it, and ship finished products that include your modifications — subject to the restrictions below. Share Gift and Download Video purchases do not include this licence or any source-code rights.",
      },
      {
        heading: "What you may not do",
        bullets: [
          "Resell, sublicense, publish or redistribute the source code itself (or a substantially unchanged copy) as a standalone product, template or asset pack, or upload the proprietary package to a public repository for redistribution.",
          "Share your download files or recovery credentials with others to obtain unauthorized copies.",
          "Claim ownership of Creative Lab's original proprietary work, or sublicense Creative Lab's proprietary assets.",
          "Remove copyright or licence notices that are legally required to be kept.",
        ],
      },
      {
        heading: "Ownership and open-source components",
        body: "Buying a licence does not transfer ownership or copyright in Creative Lab's original design and code, which remain with the creator. Packages also include open-source components (for example Three.js under the MIT licence) that remain under their own licences — those licences grant you the rights they state, independently of this licence, and their notices are included in the ZIP. Nothing here restricts rights granted directly by those open-source licences.",
      },
      {
        heading: "No warranty",
        body: "Purchased source code is provided “as is”, without warranty of fitness for a particular purpose, to the extent permitted by law. You are responsible for reviewing the code before using it in production. Statutory consumer rights are unaffected.",
      },
    ],
  },
};

const LEGAL_LINKS = [
  { slug: "about", label: "About Us" },
  { slug: "contact", label: "Contact Us" },
  { slug: "privacy", label: "Privacy Policy" },
  { slug: "terms", label: "Terms & Conditions" },
  { slug: "refunds", label: "Refund Policy" },
  { slug: "delivery", label: "Delivery Policy" },
  { slug: "payment-support", label: "Payment Support" },
  { slug: "license", label: "Digital Product License" },
];

const SectionBody = ({ section }) => {
  const bodyText = typeof section?.body === "string" ? section.body : "";
  const paragraphs = Array.isArray(section?.paragraphs) ? section.paragraphs : [];
  const bullets = Array.isArray(section?.bullets) ? section.bullets : [];
  return (
    <>
      {bodyText && <p className='mt-2 text-[15px] leading-7 text-secondary'>{bodyText}</p>}
      {paragraphs.map((paragraph) => (
        <p key={paragraph.slice(0, 48)} className='mt-2 text-[15px] leading-7 text-secondary'>{paragraph}</p>
      ))}
      {bullets.length > 0 && (
        <ul className='mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-7 text-secondary'>
          {bullets.map((bullet) => (
            <li key={bullet.slice(0, 48)}>{bullet}</li>
          ))}
        </ul>
      )}
    </>
  );
};

const PaymentSupportActions = () => {
  const navigate = useNavigate();
  const [orderId, setOrderId] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shareLink, setShareLink] = useState("");

  const postJson = async (path, payload) => {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: window.location.origin },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => null);
    return { response, data };
  };

  const handleRecover = async (event) => {
    event.preventDefault();
    setError("");
    setShareLink("");
    const trimmedOrderId = orderId.trim();
    const trimmedCode = recoveryCode.trim();
    if (!trimmedOrderId || !trimmedCode) {
      setError("Enter both your order ID and recovery code. An order ID alone never authorizes recovery.");
      return;
    }
    setBusy(true);
    try {
      const recovered = await postJson("/api/lab/recover", { orderId: trimmedOrderId, recoveryProof: trimmedCode });
      if (!recovered.response.ok || !recovered.data?.purchaseProof) {
        throw new Error(recovered.data?.error?.message || "Recovery failed. Check your order ID and code.");
      }
      const data = recovered.data;
      savePurchaseProof(data.orderId, data.purchaseProof);
      const verification = await postJson("/api/lab/verify", {
        orderId: data.orderId,
        accessToken: loadLocalOrderAccess(data.orderId),
        purchaseProof: data.purchaseProof,
      });
      const verified = verification.data;
      if (!verification.response.ok || verified?.status !== "verified") {
        throw new Error(verified?.error?.message || "Purchase could not be verified after recovery.");
      }
      const option = verified.purchaseOption || data.purchaseOption;
      if (option === "share_gift") {
        if (!data.shareProof) throw new Error("Your gift link could not be restored. Please contact support with your order ID.");
        setShareLink(`${window.location.origin}/lab/gift/${encodeURIComponent(data.shareProof)}`);
      } else if (option === "download_video") {
        navigate(`/lab/export-video/${data.orderId}`);
      } else if (option === "download_source") {
        await requestDownload({ kind: "paid", orderId: data.orderId, accessToken: loadLocalOrderAccess(data.orderId), purchaseProof: data.purchaseProof });
        setShareLink("done");
      } else {
        setShareLink("done");
      }
    } catch (err) {
      setError(err?.message || "Recovery failed. Check your order ID and code.");
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder:text-secondary focus:border-[#915EFF] focus:outline-none focus:ring-2 focus:ring-[#915EFF]/30";

  return (
    <section aria-label='Payment support actions' className='neo-surface mt-10 rounded-3xl p-6'>
      <h2 className='text-xl font-bold text-white'>Recover a purchase</h2>
      <p className='mt-2 text-sm leading-6 text-secondary'>
        Enter your order ID and the recovery code from your receipt. We verify the purchase server-side and restore only the option you originally bought — no new charge, and never with an order ID alone.
      </p>
      <form onSubmit={handleRecover} className='mt-5 space-y-4'>
        <div>
          <label htmlFor='pay-support-order-id' className='mb-1 block text-sm font-medium text-secondary'>Order ID</label>
          <input id='pay-support-order-id' type='text' value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder='CL-YYYYMMDD-XXXXXX-XXXXXXXXXX' autoComplete='off' className={inputClass} />
        </div>
        <div>
          <label htmlFor='pay-support-recovery-code' className='mb-1 block text-sm font-medium text-secondary'>Recovery code</label>
          <input id='pay-support-recovery-code' type='text' value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} placeholder='Paste the code from your receipt' autoComplete='off' className={inputClass} />
        </div>
        {error && (
          <p role='alert' className='rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100'>{error}</p>
        )}
        {shareLink && shareLink !== "done" && (
          <div role='status' className='rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100'>
            Purchase verified. Your restored gift link:{" "}
            <a className='font-bold underline break-all' href={shareLink}>{shareLink}</a>
          </div>
        )}
        {shareLink === "done" && (
          <p role='status' className='rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100'>
            Purchase verified and restored — your download has started, with no new charge.
          </p>
        )}
        <button type='submit' disabled={busy} className='inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-5 py-3 text-sm font-bold text-white shadow-[0_10px_35px_rgba(145,94,255,0.45)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60'>
          <FaKey size={14} /> {busy ? "Recovering…" : "Recover Purchase"}
        </button>
      </form>

      <div className='mt-8 flex flex-wrap gap-3 border-t border-white/10 pt-6'>
        <a
          href={`mailto:${C.supportEmail}?subject=${encodeURIComponent("Payment support request")}`}
          className='neo-raised inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white'
        >
          <FaEnvelope size={14} /> Contact Payment Support
        </a>
        <Link to='/legal/refunds' className='neo-raised inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white'>
          View Refund Policy
        </Link>
        <Link to='/legal/delivery' className='neo-raised inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white'>
          <FaDownload size={14} /> View Delivery Policy
        </Link>
      </div>
      <p className='mt-4 text-xs leading-5 text-secondary'>
        Please include your order ID in your email. Never send OTPs, UPI PINs, card PINs, passwords or your recovery code to anyone — support will never ask for them.
      </p>
    </section>
  );
};

const LegalPage = () => {
  const { slug } = useParams();
  const page = PAGES[slug] || null;

  useEffect(() => {
    document.title = page ? `${page.title} | Creative Lab` : "Legal | Creative Lab";
    const cleanupNoIndex = applyNoIndex();
    return () => {
      document.title = "Chandan Kumar | Full-Stack Developer";
      cleanupNoIndex?.();
    };
  }, [page]);

  const ready = isLegalProductionReady();
  const blockers = getLegalBlockers();

  return (
    <MotionConfig reducedMotion='user'>
      <div className='bg-primary relative z-0 min-h-screen'>
        <Navbar />
        <main className={`mx-auto w-full max-w-4xl ${styles.padding} pt-32`}>
          <Link to='/lab' className='inline-flex items-center gap-2 text-sm font-bold text-[#c4b5fd] transition hover:text-white'>
            <FaArrowLeft size={13} /> Back to Creative Lab
          </Link>

          {!page ? (
            <div className='mt-10'>
              <h1 className={styles.sectionHeadText}>Page not found.</h1>
              <p className='mt-4 text-[15px] leading-7 text-secondary'>This legal page does not exist.</p>
            </div>
          ) : (
            <>
              <p className={`${styles.sectionSubText} mt-8`}>Creative Lab · Legal</p>
              <h1 className={styles.sectionHeadText}>{page.title}.</h1>
              <p className='mt-3 text-sm text-secondary'>
                Effective date: {legalValueOrPlaceholder(C.policyEffectiveDate, "To be set by the owner after legal review.")} · Policy version {C.policyVersion}
              </p>

              {!ready && (
                <div className='mt-6 flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm leading-6 text-amber-100' role='note'>
                  <FaTriangleExclamation className='mt-0.5 shrink-0 text-amber-300' size={16} />
                  <p>
                    <strong>Owner review required before production payments ({blockers.length} item{blockers.length === 1 ? "" : "s"} outstanding).</strong>{" "}
                    Items marked [OWNER ACTION REQUIRED] must be completed by the site owner and this text legally reviewed before Creative Lab accepts any real sale.
                  </p>
                </div>
              )}

              <p className='mt-6 text-[15px] leading-7 text-secondary'>{page.intro}</p>

              <div className='mt-8 space-y-8 pb-4'>
                {page.sections.map((section) => (
                  <section key={section.heading}>
                    <h2 className='text-xl font-bold text-white'>{section.heading}</h2>
                    <SectionBody section={section} />
                  </section>
                ))}
              </div>

              {slug === "payment-support" && <PaymentSupportActions />}
            </>
          )}

          <nav aria-label='Legal pages' className='mt-10 border-t border-white/10 pt-6 pb-16'>
            <h2 className='text-sm font-bold uppercase tracking-wider text-secondary'>Legal and policies</h2>
            <ul className='mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold'>
              {LEGAL_LINKS.map((link) => (
                <li key={link.slug}>
                  <Link
                    to={`/legal/${link.slug}`}
                    aria-current={slug === link.slug ? "page" : undefined}
                    className={slug === link.slug ? "text-white" : "text-[#c4b5fd] transition hover:text-white"}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
};

export default LegalPage;
