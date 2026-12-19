export const buildReceiptText = (orderId, recoveryProof) => [
  "Creative Lab — purchase recovery receipt",
  "",
  `Order ID: ${orderId}`,
  `Recovery code: ${recoveryProof}`,
  "",
  "Keep this code safe. Use \"Recover Purchase\" on the product page with your order ID and this code to restore your purchase on any device. Never share it publicly.",
].join("\n");

export const downloadReceipt = (orderId, recoveryProof) => {
  const blob = new Blob([buildReceiptText(orderId, recoveryProof)], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `creative-lab-${orderId}-receipt.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const copyText = async (value) => {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
};