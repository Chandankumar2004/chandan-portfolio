export const previewRegistry = {
  "christmas-magic-3d": {
    type: "html",
    src: "/lab-previews/christmas-magic-3d/index.html",
  },
  "eternal-rose": {
    type: "html",
    src: "/lab-previews/eternal-rose/index.html",
  },
};

export const getPreviewEntry = (slug) => previewRegistry[slug] || null;

export const hasPreview = (slug) => Boolean(previewRegistry[slug]);

export const getPreviewIframeSrc = (slug, extraParams = {}) => {
  const entry = getPreviewEntry(slug);
  if (!entry || entry.type !== "html" || typeof entry.src !== "string") return null;
  const params = new URLSearchParams({ chrome: "0", ...extraParams });
  const separator = entry.src.includes("?") ? "&" : "?";
  return `${entry.src}${separator}${params.toString()}`;
};
