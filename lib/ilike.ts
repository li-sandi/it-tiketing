// Pola ILIKE untuk mencocokkan nilai persis (tanpa membedakan huruf besar/kecil).
// `%`, `_`, dan `\` di input dijadikan literal supaya nomor aset seperti "%"
// atau "LAP_01" tidak ikut mencocokkan aset lain.
export function escapeIlikePattern(raw: string) {
  return raw.replace(/[\\%_]/g, "\\$&");
}

// Kata kunci untuk filter `.or()` PostgREST. Karakter yang punya arti di
// sintaks filter (koma, kurung, kutip) dan wildcard dibuang, bukan di-escape.
export function sanitizeSearchTerm(raw: string) {
  return raw.replace(/[,%*()\\"_]/g, "").trim().slice(0, 80);
}
