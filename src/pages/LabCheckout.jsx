import { useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { FaArrowLeft, FaCheck, FaCopy, FaDownload, FaFlask, FaLock, FaRotateRight } from "react-icons/fa6";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { formatPrice } from "../lab/lib/catalogue";
import { LEGAL_CONFIG } from "../lab/lib/legalConfig";
import { isLocalTestProduct, saveLocalOrderAccess, savePurchaseProof, saveRecoveryProof } from "../lab/lib/localTestProducts";
import { applyNoIndex } from "../lab/lib/seo";
import { launchCashfreeCheckout } from "../lab/lib/cashfreeSdk";
import catalogueData from "../lab/data/products.json";
import { styles } from "../styles";
import { useNotifications } from "../components/lab/notifications/NotificationContext.jsx";
import { mapErrorToNotification } from "../components/lab/notifications/notificationMapper.js";

const SIMULATIONS = [
  { outcome: "success", label: "Simulate successful payment" },
  { outcome: "failed", label: "Simulate failed payment" },
  { outcome: "pending", label: "Simulate pending payment" },
  { outcome: "cancelled", label: "Simulate cancelled payment" },
  { outcome: "expire", label: "Simulate expired payment" },
  { outcome: "refund", label: "Simulate refunded payment" },
];

const createIdempotencyKey = () => {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
};

const postJson = async (path, payload) => {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.error?.message || "The local payment service is unavailable. Start it with `npm run dev:lab`.";
    throw new Error(message);
  }
  return data;
};

const downloadRecoveryReceipt = (order) => {
  const validUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const lines = [
    "Creative Lab — purchase recovery receipt",
    "========================================",
    "",
    `Order reference: ${order.orderId}`,
    `Recovery code: ${order.recoveryProof}`,
    "",
    "Keep this file private — anyone with this code plus the order",
    "reference can restore download access for this purchase.",
    `Recovery code valid until approximately: ${validUntil}`,
    "",
    "To recover access later: open your order status page, choose",
    "\"Recover purchase access\", and paste the recovery code above.",
    "Never share this code. It is never sent by email or placed in a URL.",
    "",
  ];
  const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `creative-lab-receipt-${order.orderId}.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const LabCheckout = () => {
  const { error: notifyError, success: notifySuccess, loading: notifyLoading, remove: removeNotification } = useNotifications();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const idempotencyKeyRef = useRef(createIdempotencyKey());
  const [form, setForm] = useState({ customerName: "", customerEmail: "", customerPhone: "" });
  const [order, setOrder] = useState(null);
  const [busyAction, setBusyAction] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);

  const productParam = searchParams.get("product") || "";
  const product = useMemo(
    () =>
      catalogueData.products.find(
        (item) => item.status === "published" && (item.id === productParam || item.slug === productParam)
      ) || null,
    [productParam]
  );

  useEffect(() => {
    document.title = product ? `Checkout | ${product.title} | Creative Lab` : "Checkout | Creative Lab";
    const cleanupNoIndex = applyNoIndex();
    return () => {
      document.title = "Chandan Kumar | Full-Stack Developer";
      cleanupNoIndex?.();
    };
  }, [product]);

  const availableForLocalTest = Boolean(product && isLocalTestProduct(product) && product.pricePaise > 0);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!product || busyAction) return;
    if (!consentChecked) {
      notifyError("Incomplete checkout", "Please tick the consent box to confirm you have reviewed the policies before payment.", { duration: 6000 });
      return;
    }
    setBusyAction("create");
    const loadingId = notifyLoading("Creating order", "Your secure order is being prepared…");
    try {
      const result = await postJson("/api/lab/checkout", {
        productId: product.id,
        customerName: form.customerName,
        customerEmail: form.customerEmail,
        customerPhone: form.customerPhone || undefined,
        idempotencyKey: idempotencyKeyRef.current,
        legalConsent: { policyVersion: LEGAL_CONFIG.policyVersion, acceptedAt: new Date().toISOString() },
      });
      removeNotification(loadingId);
      if (result.accessToken) {
        saveLocalOrderAccess(result.orderId, result.accessToken);
      }
      if (result.purchaseProof) {
        savePurchaseProof(result.orderId, result.purchaseProof);
      }
      if (result.recoveryProof) {
        saveRecoveryProof(result.orderId, result.recoveryProof);
      }
      setOrder(result);
      notifySuccess("Order created", `Local order ${result.orderId} created. Choose a simulation below.`, { duration: 4000 });
    } catch (submitError) {
      removeNotification(loadingId);
      const mapped = mapErrorToNotification(submitError);
      notifyError(mapped.title, mapped.body, { action: mapped.action, duration: mapped.duration, permanent: mapped.permanent });
    } finally {
      setBusyAction("");
    }
  };

  const handleLaunchPayment = async () => {
    if (!order || busyAction) return;
    setBusyAction("pay");
    const loadingId = notifyLoading("Opening payment", "Connecting to secure Cashfree checkout…");
    try {
      const result = await launchCashfreeCheckout({
        paymentSessionId: order.checkout?.paymentSessionId,
        mode: order.sdkMode || "sandbox",
        redirectTarget: "_self",
      });
      removeNotification(loadingId);
      if (result?.error) {
        notifyError("Payment window failed", result.error.message || "The secure payment window could not be opened.", { action: "Retry", duration: 8000 });
        setBusyAction("");
      }
      // If redirect was requested the browser navigates away; otherwise stay put.
      if (!result?.redirect && !result?.error) {
        setBusyAction("");
        notifyError("Payment window did not redirect", "The payment window opened but did not redirect. You can close it and return to this page to check status.", { action: "Dismiss", duration: 8000 });
      }
    } catch (launchError) {
      removeNotification(loadingId);
      notifyError("Could not open payment", launchError?.message || "Could not open the secure payment window. Please try again.", { action: "Retry", duration: 8000 });
      setBusyAction("");
    }
  };

  const handleSimulate = async (outcome) => {
    if (!order || busyAction) return;
    setBusyAction(outcome);
    const loadingId = notifyLoading("Simulating payment", `Applying ${outcome} outcome…`);
    try {
      await postJson("/api/lab/simulate", {
        orderId: order.orderId,
        accessToken: order.accessToken || "",
        outcome,
      });
      removeNotification(loadingId);
      navigate(`/lab/return?order_id=${encodeURIComponent(order.orderId)}`);
    } catch (simulateError) {
      removeNotification(loadingId);
      notifyError("Simulation failed", simulateError.message, { action: "Retry", duration: 8000 });
      setBusyAction("");
    }
  };

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-white/10 bg-[#0d0a26] px-4 py-3 text-sm text-white placeholder:text-secondary focus:border-[#915EFF] focus:outline-none";

  return (
    <MotionConfig reducedMotion='user'>
      <div className='bg-primary relative z-0 min-h-screen'>
        <Navbar />
        <main className={`mx-auto w-full max-w-5xl ${styles.padding} pt-32`}>
          <Link to='/lab' className='inline-flex items-center gap-2 text-sm font-bold text-[#c4b5fd] transition hover:text-white'>
            <FaArrowLeft size={13} /> Back to Creative Lab
          </Link>

          <p className={`${styles.sectionSubText} mt-8`}>Creative Lab · Local test checkout</p>
          <h1 className={styles.sectionHeadText}>Checkout.</h1>
          <p className='mt-3 flex max-w-2xl items-start gap-2 text-[15px] leading-7 text-secondary'>
            <FaFlask className='mt-1 shrink-0 text-fuchsia-300' size={15} />
            Secure checkout powered by Cashfree. Prices are confirmed by the server catalogue when the order is created; payment is verified server-side before any download or gift link is issued.
          </p>

          {!product && (
            <div className='neo-surface mt-10 rounded-3xl p-6 sm:p-8' role='alert'>
              <h2 className='text-xl font-bold text-white'>Product not found.</h2>
              <p className='mt-3 text-sm leading-6 text-secondary'>
                Open checkout from a product page, or the selected creation is not currently published.
              </p>
            </div>
          )}

          {product && !availableForLocalTest && (
            <div className='neo-surface mt-10 rounded-3xl p-6 sm:p-8' role='alert'>
              <h2 className='text-xl font-bold text-white'>Local test checkout is not enabled for this product.</h2>
              <p className='mt-3 text-sm leading-6 text-secondary'>
                {product.pricePaise === 0
                  ? "This is a free creation. Paid checkout is only used for paid products."
                  : "Demo products stay preview-only unless they are explicitly designated as local test products."}
              </p>
              <Link to={`/lab/${product.slug}`} className='neo-raised mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white'>
                View product
              </Link>
            </div>
          )}

          {availableForLocalTest && (
            <div className='mt-10 grid gap-8 pb-16 lg:grid-cols-[1.4fr_1fr]'>
              <section aria-label='Customer details' className='neo-surface rounded-3xl p-6 sm:p-8'>
                <h2 className='text-xl font-bold text-white'>Customer details</h2>
                <form onSubmit={handleSubmit} noValidate={false} className='mt-6 space-y-5'>
                  <div>
                    <label htmlFor='checkout-name' className='text-sm font-semibold text-white'>Full name</label>
                    <input
                      id='checkout-name'
                      className={inputClass}
                      value={form.customerName}
                      onChange={(event) => setForm({ ...form, customerName: event.target.value })}
                      required
                      autoComplete='name'
                      placeholder='Your name'
                    />
                  </div>
                  <div>
                    <label htmlFor='checkout-email' className='text-sm font-semibold text-white'>Email</label>
                    <input
                      id='checkout-email'
                      type='email'
                      className={inputClass}
                      value={form.customerEmail}
                      onChange={(event) => setForm({ ...form, customerEmail: event.target.value })}
                      required
                      autoComplete='email'
                      placeholder='you@example.com'
                    />
                  </div>
                  <div>
                    <label htmlFor='checkout-phone' className='text-sm font-semibold text-white'>Phone <span className='font-normal text-secondary'>(optional)</span></label>
                    <input
                      id='checkout-phone'
                      type='tel'
                      className={inputClass}
                      value={form.customerPhone}
                      onChange={(event) => setForm({ ...form, customerPhone: event.target.value })}
                      autoComplete='tel'
                      placeholder='+91 …'
                    />
                  </div>

                  <div className='rounded-xl border border-white/10 bg-white/5 p-4 text-sm leading-6 text-secondary'>
                    <p>
                      Product: <span className='font-semibold text-white'>{product.title} · v{product.version}</span> · Payable:{" "}
                      <span className='font-semibold text-white'>{formatPrice(product.pricePaise)}</span> · No additional taxes added at checkout · Instant digital delivery, no shipping.
                    </p>
                  </div>
                  <label htmlFor='legal-consent-lab' className='flex cursor-pointer items-start gap-3 text-sm leading-6 text-white'>
                    <input
                      id='legal-consent-lab'
                      type='checkbox'
                      checked={consentChecked}
                      onChange={(event) => setConsentChecked(event.target.checked)}
                      className='mt-1 h-4 w-4 shrink-0 accent-[#915EFF]'
                    />
                    <span>
                      I have reviewed and agree to the{" "}
                      <Link to='/legal/terms' target='_blank' rel='noreferrer' className='font-bold text-[#c4b5fd] underline-offset-2 hover:text-white hover:underline'>Terms &amp; Conditions</Link>,{" "}
                      <Link to='/legal/privacy' target='_blank' rel='noreferrer' className='font-bold text-[#c4b5fd] underline-offset-2 hover:text-white hover:underline'>Privacy Policy</Link>,{" "}
                      <Link to='/legal/refunds' target='_blank' rel='noreferrer' className='font-bold text-[#c4b5fd] underline-offset-2 hover:text-white hover:underline'>Refund Policy</Link>{" "}
                      and{" "}
                      <Link to='/legal/delivery' target='_blank' rel='noreferrer' className='font-bold text-[#c4b5fd] underline-offset-2 hover:text-white hover:underline'>Delivery Policy</Link>.
                    </span>
                  </label>

                  {!order ? (
                    <button
                      type='submit'
                      disabled={busyAction === "create"}
                      className='flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-5 py-3.5 text-base font-bold text-white shadow-[0_10px_35px_rgba(145,94,255,0.45)] disabled:cursor-not-allowed disabled:opacity-60'
                    >
                      <FaLock size={15} />
                      {busyAction === "create" ? "Creating local order…" : "Create local test order"}
                    </button>
                  ) : (
                    <p className='flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200'>
                      <FaCheck size={13} /> Local order {order.orderId} created. Choose a simulation below.
                    </p>
                  )}
                </form>

                {order && order.recoveryProof && (
                  <div className='mt-6 rounded-2xl border border-violet-400/30 bg-violet-500/10 p-5'>
                    <h3 className='text-base font-bold text-white'>Save your recovery receipt</h3>
                    <p className='mt-2 text-sm leading-6 text-[#d8ccff]'>
                      This code restores access to your purchase on any device for about a year — even if this
                      browser&apos;s session is gone. An order ID alone never grants access. Download the receipt and
                      keep it private; never share it or put it in a URL.
                    </p>
                    <label htmlFor='recovery-code' className='mt-4 block text-xs font-semibold uppercase tracking-wider text-secondary'>
                      Recovery code
                    </label>
                    <textarea
                      id='recovery-code'
                      readOnly
                      rows={3}
                      value={order.recoveryProof}
                      className='mt-1.5 w-full break-all rounded-xl border border-white/10 bg-[#0d0a26] px-3 py-2 font-mono text-[11px] leading-5 text-white'
                    />
                    <div className='mt-3 flex flex-wrap gap-2'>
                      <button
                        type='button'
                        onClick={() => downloadRecoveryReceipt(order)}
                        className='neo-raised inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white'
                      >
                        <FaDownload size={13} /> Download receipt (.txt)
                      </button>
                      <button
                        type='button'
                        onClick={() => navigator.clipboard?.writeText(order.recoveryProof)}
                        className='neo-inset inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-[#e6e0ff]'
                      >
                        <FaCopy size={13} /> Copy code
                      </button>
                    </div>
                  </div>
                )}

                {order && order.mode === "cashfree" && (
                  <div className='mt-4 rounded-xl border border-white/10 bg-white/5 p-4'>
                    <p className='flex items-start gap-2 text-sm leading-6 text-secondary'>
                      <FaLock className='mt-1 shrink-0 text-[#c4b5fd]' size={14} />
                      Order {order.orderId} created. Continue to secure Cashfree payment — the status page verifies the
                      payment on the server before any download or gift link. Save the recovery receipt above first.
                    </p>
                    <button
                      type='button'
                      onClick={handleLaunchPayment}
                      disabled={Boolean(busyAction)}
                      className='mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#915EFF] to-fuchsia-500 px-5 py-3 text-base font-bold text-white shadow-[0_10px_35px_rgba(145,94,255,0.45)] disabled:cursor-not-allowed disabled:opacity-60'
                    >
                      <FaLock size={15} />
                      {busyAction === "pay" ? "Opening secure payment…" : "Continue to secure payment"}
                    </button>
                  </div>
                )}

                {order && order.mode !== "cashfree" && (
                  <div className='mt-6 border-t border-white/10 pt-6'>
                    <h3 className='flex items-center gap-2 text-base font-bold text-white'>
                      <FaFlask size={14} className='text-fuchsia-300' /> Simulate the payment result
                    </h3>
                    <div className='mt-4 grid gap-3 sm:grid-cols-2'>
                      {SIMULATIONS.map((simulation) => (
                        <button
                          key={simulation.outcome}
                          type='button'
                          disabled={Boolean(busyAction)}
                          onClick={() => handleSimulate(simulation.outcome)}
                          className='neo-inset rounded-xl px-4 py-3 text-left text-sm font-semibold text-[#e6e0ff] transition hover:text-white disabled:cursor-not-allowed disabled:opacity-50'
                        >
                          {busyAction === simulation.outcome ? "Applying…" : simulation.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type='button'
                      disabled={Boolean(busyAction)}
                      onClick={() => navigate(`/lab/return?order_id=${encodeURIComponent(order.orderId)}`)}
                      className='mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#c4b5fd] transition hover:text-white disabled:opacity-50'
                    >
                      <FaRotateRight size={12} /> View order status without simulating
                    </button>
                  </div>
                )}
              </section>

              <aside aria-label='Order summary' className='lg:sticky lg:top-28 lg:self-start'>
                <div className='neo-surface rounded-3xl p-6 sm:p-7'>
                  <h2 className='text-lg font-bold text-white'>Order summary</h2>
                  <dl className='mt-5 space-y-4 text-sm'>
                    <div>
                      <dt className='text-secondary'>Product</dt>
                      <dd className='mt-1 text-base font-bold text-white'>{product.title}</dd>
                    </div>
                    <div className='flex items-center justify-between'>
                      <dt className='text-secondary'>Version</dt>
                      <dd className='font-semibold text-white'>v{product.version}</dd>
                    </div>
                    <div className='flex items-center justify-between'>
                      <dt className='text-secondary'>Category</dt>
                      <dd className='font-semibold text-white'>{product.category}</dd>
                    </div>
                    <div className='flex items-center justify-between border-t border-white/10 pt-4'>
                      <dt className='text-secondary'>Total (INR)</dt>
                      <dd className='text-xl font-black text-white'>{formatPrice(product.pricePaise)}</dd>
                    </div>
                  </dl>
                  <p className='mt-5 text-xs leading-5 text-secondary'>
                    One-time payment · UPI in production (Phase 07) · Source-code download unlocks in Phase 08. The
                    amount charged is always taken from the server catalogue, never from this page.
                  </p>
                  <Link to={`/lab/${product.slug}`} className='mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#c4b5fd] transition hover:text-white'>
                    <FaArrowLeft size={12} /> Back to product
                  </Link>
                </div>
              </aside>
            </div>
          )}
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
};

export default LabCheckout;
