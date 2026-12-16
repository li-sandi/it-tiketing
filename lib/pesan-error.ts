// Pesan error yang aman untuk ditampilkan ke pengguna.
// Error dari fungsi database kita sendiri (RAISE EXCEPTION, kode P0001) memang
// ditulis untuk pengguna, misalnya "Stok tidak mencukupi". Error lain (nama
// tabel, constraint, detail PostgREST) hanya dicatat di log server.

type ErrorLike = { message?: string | null; code?: string | null } | null | undefined;

export function pesanErrorAman(error: ErrorLike, fallback: string): string {
  if (error?.code === "P0001" && error.message) return error.message;
  if (error?.message) console.error(`${fallback} (detail: ${error.message})`);
  return fallback;
}
