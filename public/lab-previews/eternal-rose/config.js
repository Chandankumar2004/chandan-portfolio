// Eternal Rose v2 — editable personalization config.
// Edit the values below and reload the page. No build step required.
window.ROSE_CONFIG = {
  // Shown in the cinematic finale ("For <recipientName>").
  recipientName: "My Love",
  // Signature line under the message.
  senderName: "Chandan",
  // Romantic message that fades in over the final scene.
  message: "A rose that blooms forever, just like us.",

  // Subtle "Creative Lab" watermark in the unpaid preview.
  watermark: true,

  // Rose colour presets (base = deep petal tone, tip = glowing petal edge).
  colors: {
    default: "crimson",
    presets: {
      crimson: { base: "#7a0e26", tip: "#f03a5e", label: "Crimson" },
      blush: { base: "#c2456b", tip: "#ffb3c8", label: "Blush" },
      violet: { base: "#4b1d8f", tip: "#a678ff", label: "Violet" },
      gold: { base: "#9a5b12", tip: "#ffc95e", label: "Golden" },
      ivory: { base: "#b3a182", tip: "#fff3da", label: "Ivory" },
    },
  },
};
