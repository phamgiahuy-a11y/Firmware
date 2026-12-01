export function formatTimeHHMM(isoString) {
  if (!isoString) return "--:--";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "--:--";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatDateShort(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}`;
}

export function formatDurationLabel(seconds) {
  const sec = Number(seconds) || 10;
  if (sec >= 60 && sec % 60 === 0) {
    return `${sec / 60} phút`;
  }
  return `${sec} giây`;
}

export function formatSensitivityLabel(val) {
  if (val === "low") return "Thấp";
  if (val === "high") return "Cao";
  return "Trung bình";
}
