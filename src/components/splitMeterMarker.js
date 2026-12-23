// Split meter (Indoor + Outdoor Unit over PLC) map marker, shared by the
// Network Map and the Map & Locations page: a rounded square split into two
// halves (I / O), coloured by the backend's telemetry-based connectivity.
export const SPLIT_STATUS_COLOURS = {
  ONLINE: "#4cceac", PLC_DISCONNECTED: "#f2b705", GSM_DISCONNECTED: "#ff8c42",
  CLOUD_CONNECTION_LOST: "#ff8c42", OFFLINE: "#db4f4a", UNKNOWN: "#9aa5b8",
};

export function splitStatusColour(status) {
  return SPLIT_STATUS_COLOURS[status] || SPLIT_STATUS_COLOURS.UNKNOWN;
}

export function splitMeterIcon(status, selected) {
  const c = splitStatusColour(status);
  const s = selected ? 58 : 50;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 50 50">
    <rect x="5" y="5" width="40" height="40" rx="10" fill="#1f2a7a" stroke="${c}" stroke-width="4"/>
    <rect x="11" y="11" width="12" height="28" rx="3" fill="white"/>
    <rect x="27" y="11" width="12" height="28" rx="3" fill="${c}"/>
    <path d="M23 25 H27" stroke="white" stroke-width="2.5" stroke-dasharray="2 1.5"/>
    <text x="17" y="30" font-family="Arial" font-weight="700" font-size="11" fill="#1f2a7a" text-anchor="middle">I</text>
    <text x="33" y="30" font-family="Arial" font-weight="700" font-size="11" fill="white" text-anchor="middle">O</text>
  </svg>`;
  return {
    url: `data:image/svg+xml,${encodeURIComponent(svg)}`,
    scaledSize: { width: s, height: s, equals: () => false },
    anchor: { x: s / 2, y: s / 2, equals: () => false },
  };
}
