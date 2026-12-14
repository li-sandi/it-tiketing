"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import MarkdownSteps from "@/components/ui/MarkdownSteps";
import { useToast } from "@/components/ui/ToastProvider";

type Article = {
  id: string;
  judul: string;
  grup: string;
  masalah: string;
  solusi: string;
  kata_kunci: string[];
  status: "draft" | "published";
  is_internal?: boolean;
  diperbarui_pada: string;
};

const GROUPS = [
  "Network & VPN",
  "Hardware & Periferal",
  "Software & Aplikasi",
  "Laptop Lifecycle & Performa",
  "Akses & Keamanan",
  "Internal IT",
  "Lainnya",
];

export default function WikiClient({
  initialArticles,
  isStaff,
}: {
  initialArticles: Article[];
  isStaff: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const { toast } = useToast();
  const [searchOverride, setSearchOverride] = useState<{
    forUrlQuery: string;
    value: string;
  } | null>(null);
  const search =
    searchOverride && searchOverride.forUrlQuery === urlQuery
      ? searchOverride.value
      : urlQuery;
  const setSearch = (value: string) => {
    setSearchOverride({ forUrlQuery: urlQuery, value });
  };
  const [groupFilter, setGroupFilter] = useState("Semua");

  const [judul, setJudul] = useState("");
  const [grup, setGrup] = useState("Software & Aplikasi");
  const [masalah, setMasalah] = useState("");
  const [solusi, setSolusi] = useState("");
  const [kataKunci, setKataKunci] = useState("");
  const [status, setStatus] = useState<"draft" | "published">("published");
  const [isInternal, setIsInternal] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editJudul, setEditJudul] = useState("");
  const [editGrup, setEditGrup] = useState("Software & Aplikasi");
  const [editMasalah, setEditMasalah] = useState("");
  const [editSolusi, setEditSolusi] = useState("");
  const [editKataKunci, setEditKataKunci] = useState("");
  const [editStatus, setEditStatus] = useState<"draft" | "published">("published");
  const [editIsInternal, setEditIsInternal] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visible = initialArticles.filter((a) => {
    if (groupFilter !== "Semua" && a.grup !== groupFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        a.judul.toLowerCase().includes(q) ||
        a.masalah.toLowerCase().includes(q) ||
        a.solusi.toLowerCase().includes(q)
      );
    }
    return true;
  });

  function startEdit(article: Article) {
    setEditingId(article.id);
    setEditJudul(article.judul);
    setEditGrup(article.grup);
    setEditMasalah(article.masalah);
    setEditSolusi(article.solusi);
    setEditKataKunci(article.kata_kunci.join(", "));
    setEditStatus(article.status);
    setEditIsInternal(Boolean(article.is_internal));
    setError(null);
  }

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/wiki", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          judul,
          grup,
          masalah,
          solusi,
          kata_kunci: kataKunci,
          status,
          is_internal: isInternal,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Gagal menambah artikel.");
      setJudul("");
      setMasalah("");
      setSolusi("");
      setKataKunci("");
      setIsInternal(false);
      toast("Artikel SOP berhasil ditambahkan.", "success");
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menambah artikel.";
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/wiki/${encodeURIComponent(editingId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          judul: editJudul,
          grup: editGrup,
          masalah: editMasalah,
          solusi: editSolusi,
          kata_kunci: editKataKunci,
          status: editStatus,
          is_internal: editIsInternal,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Gagal menyimpan perubahan artikel.");
      setEditingId(null);
      toast("Artikel SOP berhasil diperbarui.", "success");
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menyimpan perubahan artikel.";
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  async function togglePublish(article: Article) {
    setBusy(true);
    setError(null);
    try {
      const nextStatus = article.status === "published" ? "draft" : "published";
      const res = await fetch(`/api/wiki/${encodeURIComponent(article.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Gagal memperbarui artikel.");
      toast(
        nextStatus === "published"
          ? "Artikel diterbitkan."
          : "Artikel diubah ke draf.",
        "success",
      );
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memperbarui artikel.";
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteArticle() {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/wiki/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Gagal menghapus artikel.");
      setDeleteTarget(null);
      toast("Artikel SOP berhasil dihapus.", "success");
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menghapus artikel.";
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Artikel SOP?"
        message={`Artikel "${deleteTarget?.judul ?? ""}" akan dihapus permanen dari basis pengetahuan.`}
        confirmLabel="Hapus Artikel"
        danger
        busy={busy}
        onConfirm={() => void confirmDeleteArticle()}
        onCancel={() => setDeleteTarget(null)}
      />

      <div className="flex flex-wrap gap-3 rounded-xl border bg-[var(--surface)] p-4 shadow-xs">
        <input
          aria-label="Cari artikel SOP"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari SOP atau gejala masalah"
          className="flex-1 rounded-lg border px-3 py-2 text-sm"
        />
        <select
          aria-label="Filter kelompok artikel"
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          className="rounded-lg border px-3 py-2 text-sm"
        >
          <option value="Semua">Semua Kelompok</option>
          {GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      {isStaff && (
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-xl border bg-[var(--surface)] p-5 shadow-xs"
        >
          <h2 className="text-base font-semibold text-[var(--foreground)]">
            Tulis Artikel Wiki / SOP Baru
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              aria-label="Judul SOP"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Judul SOP"
              required
              className="rounded-lg border px-3 py-2 text-sm sm:col-span-2"
            />
            <select
              aria-label="Kelompok SOP"
              value={grup}
              onChange={(e) => setGrup(e.target.value)}
              className="rounded-lg border px-3 py-2 text-sm"
            >
              {GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <textarea
            aria-label="Gejala atau masalah"
            value={masalah}
            onChange={(e) => setMasalah(e.target.value)}
            placeholder="Gejala / masalah yang dialami pengguna"
            required
            rows={2}
            className="w-full rounded-lg border px-3 py-2 text-sm"
          />
          <textarea
            aria-label="Langkah penyelesaian"
            value={solusi}
            onChange={(e) => setSolusi(e.target.value)}
            placeholder="Langkah penyelesaian / cek mandiri (mendukung daftar bernomor 1. 2. dan blok kode ```)"
            required
            rows={3}
            className="w-full rounded-lg border px-3 py-2 text-sm"
          />
          <div className="flex flex-wrap items-center gap-3">
            <input
              aria-label="Kata kunci"
              value={kataKunci}
              onChange={(e) => setKataKunci(e.target.value)}
              placeholder="Kata kunci (pisahkan koma)"
              className="min-w-44 flex-1 rounded-lg border px-3 py-1.5 text-sm"
            />
            <select
              aria-label="Status penerbitan"
              value={status}
              onChange={(e) =>
                setStatus(e.target.value === "draft" ? "draft" : "published")
              }
              className="rounded-lg border px-3 py-1.5 text-sm"
            >
              <option value="published">Terbitkan</option>
              <option value="draft">Simpan sebagai Draf</option>
            </select>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--secondary)]">
              <input
                type="checkbox"
                checked={isInternal}
                onChange={(e) => setIsInternal(e.target.checked)}
              />
              Khusus Internal IT
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-9 rounded-lg bg-[#1d4ed8] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
            >
              Simpan Artikel
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="space-y-3">
        {visible.map((article) => {
          const isEditing = editingId === article.id;
          return (
            <article key={article.id} className="space-y-3 rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
              {isEditing ? (
                <form onSubmit={handleSaveEdit} className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--foreground)]">
                      Edit Artikel SOP
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="text-xs font-medium text-[var(--muted)] hover:underline"
                    >
                      Batal Edit
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      aria-label="Edit judul SOP"
                      value={editJudul}
                      onChange={(e) => setEditJudul(e.target.value)}
                      required
                      className="rounded-lg border px-3 py-2 text-sm sm:col-span-2"
                    />
                    <select
                      aria-label="Edit kelompok SOP"
                      value={editGrup}
                      onChange={(e) => setEditGrup(e.target.value)}
                      className="rounded-lg border px-3 py-2 text-sm"
                    >
                      {GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    aria-label="Edit gejala masalah"
                    value={editMasalah}
                    onChange={(e) => setEditMasalah(e.target.value)}
                    required
                    rows={2}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                  />
                  <textarea
                    aria-label="Edit langkah penyelesaian"
                    value={editSolusi}
                    onChange={(e) => setEditSolusi(e.target.value)}
                    required
                    rows={4}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      aria-label="Edit kata kunci"
                      value={editKataKunci}
                      onChange={(e) => setEditKataKunci(e.target.value)}
                      placeholder="Kata kunci (pisahkan koma)"
                      className="min-w-44 flex-1 rounded-lg border px-3 py-1.5 text-sm"
                    />
                    <select
                      aria-label="Edit status penerbitan"
                      value={editStatus}
                      onChange={(e) =>
                        setEditStatus(e.target.value === "draft" ? "draft" : "published")
                      }
                      className="rounded-lg border px-3 py-1.5 text-sm"
                    >
                      <option value="published">Terbitkan</option>
                      <option value="draft">Draf</option>
                    </select>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--secondary)]">
                      <input
                        type="checkbox"
                        checked={editIsInternal}
                        onChange={(e) => setEditIsInternal(e.target.checked)}
                      />
                      Khusus Internal IT
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-9 rounded-lg bg-[#1d4ed8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
                    >
                      {busy ? "Menyimpan" : "Simpan Perubahan"}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800">
                          {article.grup}
                        </span>
                        {article.status === "draft" && (
                          <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                            Draf
                          </span>
                        )}
                        {article.is_internal ? (
                          <span className="rounded-md border border-slate-300 bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-medium text-[var(--secondary)]">
                            Internal IT
                          </span>
                        ) : (
                          article.status === "published" && (
                            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                              Publik (/panduan)
                            </span>
                          )
                        )}
                      </div>
                      <h3 className="mt-1.5 text-base font-semibold text-[var(--foreground)]">
                        {article.judul}
                      </h3>
                    </div>
                    {isStaff && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => startEdit(article)}
                          className="rounded-lg border bg-[var(--surface)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-muted)]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void togglePublish(article)}
                          className="rounded-lg border bg-[var(--surface)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-muted)]"
                        >
                          {article.status === "published" ? "Jadikan Draf" : "Terbitkan"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setDeleteTarget(article)}
                          className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                        >
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-[var(--secondary)]">
                    <strong className="text-[var(--foreground)]">Masalah:</strong> {article.masalah}
                  </p>
                  <div className="rounded-lg border bg-[var(--surface-muted)] p-3.5">
                    <MarkdownSteps content={article.solusi} />
                  </div>
                </>
              )}
            </article>
          );
        })}
        {visible.length === 0 && (
          <p className="rounded-xl border bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">
            Belum ada artikel SOP yang cocok.
          </p>
        )}
      </div>
    </div>
  );
}
