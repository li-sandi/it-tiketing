// Menyamarkan data yang tidak perlu dikirim ke layanan AI (Gemini) sebelum
// keluhan dipakai sebagai prompt. Ini saringan kasar: tujuannya agar password,
// email, nomor HP, dan ID remote yang terlanjur diketik tidak ikut terkirim.

const RULES: Array<[RegExp, string]> = [
  // "password: abc", "pass = abc", "sandi abc", "pw:abc"
  [/\b(password|passwd|pass|pw|sandi|kata\s*sandi|pin)\b\s*[:=]?\s*\S+/gi, "$1 [disamarkan]"],
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]"],
  // Nomor HP Indonesia (08xx / +628xx / 628xx)
  [/(?:\+?62|0)8[\d\s-]{7,14}\d/g, "[nomor HP]"],
  // Deret angka panjang (ID AnyDesk/UltraViewer, NIK, rekening)
  [/\b\d(?:[\s-]?\d){7,}\b/g, "[angka disamarkan]"],
];

export function redaksiUntukAi(text: string): string {
  let out = text;
  for (const [pattern, replacement] of RULES) {
    out = out.replace(pattern, replacement);
  }
  return out;
}
