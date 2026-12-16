// Web push hanya boleh dikirim ke layanan push browser resmi. Tanpa daftar ini,
// server bisa diminta mengirim permintaan ke alamat mana pun (SSRF terbatas).
const PUSH_HOST_SUFFIXES = [
  "fcm.googleapis.com", // Chrome, Edge (Chromium), Android
  "android.googleapis.com",
  "push.services.mozilla.com", // Firefox
  "push.apple.com", // Safari / iOS
  "notify.windows.com", // Edge lama / Windows
];

export function isAllowedPushHost(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}
