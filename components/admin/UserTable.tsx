"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type User = {
  id: string;
  nama: string;
  email: string;
  peran: "user" | "it" | "admin" | "ga";
  site_id: string | null;
};

type Site = { id: string; nama: string };

export default function UserTable({
  users,
  sites,
}: {
  users: User[];
  sites: Site[];
}) {
  const router = useRouter();
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [passwordUserId, setPasswordUserId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  function closePasswordForm() {
    setPasswordUserId(null);
    setNewPassword("");
    setShowPassword(false);
  }

  async function changePassword(user: User) {
    if (newPassword.trim().length < 8) {
      setError("Kata sandi minimal 8 karakter.");
      return;
    }
    setLoadingId(user.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/admin/users/${encodeURIComponent(user.id)}/password`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: newPassword }),
        },
      );
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Gagal mengganti kata sandi.");
      closePasswordForm();
      setNotice(`Kata sandi ${user.nama} sudah diganti. Sampaikan ke yang bersangkutan secara langsung.`);
    } catch (passwordError) {
      setError(
        passwordError instanceof Error
          ? passwordError.message
          : "Gagal mengganti kata sandi.",
      );
    } finally {
      setLoadingId(null);
    }
  }

  async function updateUser(
    id: string,
    field: "peran" | "site_id",
    value: string,
  ) {
    setLoadingId(id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/admin/users/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [field]: value || null }),
        },
      );
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Gagal mengubah user.");
      router.refresh();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Gagal mengubah user.",
      );
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          {notice}
        </p>
      )}
      <div className="overflow-x-auto rounded-xl border bg-[var(--surface)] shadow-xs">
        <table className="w-full whitespace-nowrap text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-[var(--muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">Nama &amp; Email</th>
              <th className="px-4 py-3 font-medium">Peran</th>
              <th className="px-4 py-3 font-medium">Site</th>
              <th className="px-4 py-3 font-medium">Kata Sandi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.map((user) => (
              <tr
                key={user.id}
                className={
                  loadingId === user.id
                    ? "opacity-50"
                    : "hover:bg-[var(--surface-muted)]"
                }
              >
                <td className="px-4 py-3">
                  <div className="font-medium text-[var(--foreground)]">{user.nama}</div>
                  <div className="text-xs text-[var(--muted)]">{user.email}</div>
                </td>
                <td className="px-4 py-3">
                  <select
                    aria-label={`Peran ${user.nama}`}
                    value={user.peran}
                    disabled={loadingId !== null}
                    onChange={(event) =>
                      void updateUser(user.id, "peran", event.target.value)
                    }
                    className="rounded-lg border px-2.5 py-1 text-sm"
                  >
                    <option value="user">User</option>
                    <option value="it">IT</option>
                    <option value="ga">GA</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <select
                    aria-label={`Site ${user.nama}`}
                    value={user.site_id ?? ""}
                    disabled={loadingId !== null}
                    onChange={(event) =>
                      void updateUser(user.id, "site_id", event.target.value)
                    }
                    className="rounded-lg border px-2.5 py-1 text-sm"
                  >
                    <option value="">Tidak ada site</option>
                    {sites.map((site) => (
                      <option key={site.id} value={site.id}>
                        {site.nama}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  {passwordUserId === user.id ? (
                    <form
                      className="flex flex-wrap items-center gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void changePassword(user);
                      }}
                    >
                      <input
                        type={showPassword ? "text" : "password"}
                        aria-label={`Kata sandi baru ${user.nama}`}
                        placeholder="Minimal 8 karakter"
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={72}
                        required
                        autoFocus
                        value={newPassword}
                        disabled={loadingId !== null}
                        onChange={(event) => setNewPassword(event.target.value)}
                        className="w-44 rounded-lg border px-2.5 py-1 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="text-xs font-medium text-blue-700 hover:underline"
                      >
                        {showPassword ? "Sembunyikan" : "Lihat"}
                      </button>
                      <button
                        type="submit"
                        disabled={loadingId !== null}
                        className="rounded-lg bg-[#1d4ed8] px-3 py-1 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={closePasswordForm}
                        className="rounded-lg border px-3 py-1 text-xs font-medium"
                      >
                        Batal
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      disabled={loadingId !== null}
                      onClick={() => {
                        closePasswordForm();
                        setError(null);
                        setNotice(null);
                        setPasswordUserId(user.id);
                      }}
                      className="rounded-lg border px-3 py-1 text-xs font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
                    >
                      Ganti sandi
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-[var(--muted)]">
                  Belum ada user.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
