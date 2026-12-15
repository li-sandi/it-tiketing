"use client";

import { useState, type FormEvent } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { mapSupabaseAuthError } from "@/lib/auth-errors";
import { createClient } from "@/lib/supabase/client";

export default function ProfilClient({
  nama,
  email,
  peran,
  siteNama,
}: {
  nama: string;
  email: string;
  peran: string;
  siteNama: string;
}) {
  const { toast } = useToast();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePasswordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateErr) {
        const mapped = mapSupabaseAuthError(updateErr.message);
        setError(mapped);
        toast(mapped, "error");
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      toast("Kata sandi berhasil diperbarui.", "success");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal memperbarui kata sandi.";
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 rounded-xl border bg-[var(--surface)] p-5 shadow-xs sm:grid-cols-2">
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Nama Lengkap</p>
          <p className="mt-0.5 text-sm font-semibold text-[var(--foreground)]">
            {nama}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Email Akun</p>
          <p className="mt-0.5 text-sm font-medium text-[var(--foreground)]">
            {email}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Peran Sistem</p>
          <p className="mt-0.5 text-sm font-semibold uppercase text-blue-700">
            {peran}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Site Operasional</p>
          <p className="mt-0.5 text-sm font-medium text-[var(--foreground)]">
            {siteNama}
          </p>
        </div>
      </section>

      <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--foreground)]">
              Keamanan &amp; Ubah Kata Sandi
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Gunakan minimal 8 karakter kombinasi huruf dan angka.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswords((v) => !v)}
            className="rounded-lg border bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            {showPasswords ? "Sembunyikan" : "Lihat Kata Sandi"}
          </button>
        </div>

        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-password"
                className="mb-1 block text-xs font-medium text-[var(--secondary)]"
              >
                Kata Sandi Baru
              </label>
              <input
                id="new-password"
                type={showPasswords ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                required
                disabled={busy}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="confirm-new-password"
                className="mb-1 block text-xs font-medium text-[var(--secondary)]"
              >
                Ulangi Kata Sandi Baru
              </label>
              <input
                id="confirm-new-password"
                type={showPasswords ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                required
                disabled={busy}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="min-h-9 rounded-lg bg-[#1d4ed8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
          >
            {busy ? "Menyimpan" : "Simpan Kata Sandi Baru"}
          </button>
        </form>
      </section>
    </div>
  );
}
