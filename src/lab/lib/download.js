const triggerSave = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName || "download.zip";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const requestDownload = async (issuePayload) => {
  const issueResponse = await fetch("/api/lab/download-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(issuePayload),
  });
  const issued = await issueResponse.json().catch(() => null);
  if (!issueResponse.ok) {
    const error = new Error(issued?.error?.message || "Could not prepare this download.");
    error.code = issued?.error?.code || "";
    throw error;
  }

  const downloadResponse = await fetch("/api/lab/download", {
    headers: { Authorization: `Bearer ${issued.token}` },
  });
  if (!downloadResponse.ok) {
    const data = await downloadResponse.json().catch(() => null);
    const error = new Error(data?.error?.message || "The download could not be completed.");
    error.code = data?.error?.code || "";
    throw error;
  }
  const blob = await downloadResponse.blob();
  triggerSave(blob, issued.fileName);
  return issued;
};
