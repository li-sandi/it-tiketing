"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PrioritasBadge, StatusBadge } from "@/components/tiket/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { buildAssetCsvTemplate } from "@/lib/aset-csv";

type AssetRow = {
  id: string;
  nomor_aset: string;
  nama_perangkat: string;
  tipe: string;
  ram_gb: number | null;
  site_id: string | null;
  pemegang_nama: string | null;
  anydesk_id: string | null;
  uv_id: string | null;
  status: string;
  sites?: { nama: string } | { nama: string }[] | null;
};

type SiteOption = { id: string; nama: string };

type AssetHistoryTicket = {
  id: string;
  nomor_tiket: string;
  deskripsi: string;
  prioritas: string;
  status: string;
  dibuat_pada: string;
  selesai_pada: string | null;
  catatan_solusi: string | null;
  kategori: string;
};

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}

export default function AssetClient({
  assets,
  sites,
}: {
  assets: AssetRow[];
  sites: SiteOption[];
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
  const [nomorAset, setNomorAset] = useState("");
  const [namaPerangkat, setNamaPerangkat] = useState("");
  const [tipe, setTipe] = useState("laptop");
  const [ramGb, setRamGb] = useState("");
  const [siteId, setSiteId] = useState(sites[0]?.id ?? "");
  const [pemegangNama, setPemegangNama] = useState("");
  const [anydeskId, setAnydeskId] = useState("");
  const [uvId, setUvId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvNotice, setCsvNotice] = useState<string | null>(null);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);

  const [historyAsset, setHistoryAsset] = useState<AssetRow | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyTickets, setHistoryTickets] = useState<AssetHistoryTicket[]>([]);

  const [editingAsset, setEditingAsset] = useState<AssetRow | null>(null);
  const [editNama, setEditNama] = useState("");
  const [editTipe, setEditTipe] = useState("laptop");
  const [editRamGb, setEditRamGb] = useState("");
  const [editSiteId, setEditSiteId] = useState("");
  const [editPemegang, setEditPemegang] = useState("");
  const [editAnydesk, setEditAnydesk] = useState("");
  const [editUv, setEditUv] = useState("");
  const [editStatus, setEditStatus] = useState("aktif");
  const [editBusy, setEditBusy] = useState(false);

  useEffect(() => {
    if (!historyAsset && !editingAsset) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (editingAsset && !editBusy) setEditingAsset(null);
        else if (historyAsset) setHistoryAsset(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [historyAsset, editingAsset, editBusy]);

  async function openHistory(asset: AssetRow) {
    setHistoryAsset(asset);
    setHistoryLoading(true);
    setHistoryError(null);
    setHistoryTickets([]);
    try {
      const res = await fetch(`/api/aset/${encodeURIComponent(asset.id)}/history`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        error?: string;
        history?: AssetHistoryTicket[];
      };
      if (!res.ok) throw new Error(data.error ?? "Gagal memuat riwayat servis.");
      setHistoryTickets(data.history ?? []);
    } catch (err) {
      setHistoryError(
        err instanceof Error ? err.message : "Gagal memuat riwayat servis.",
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  function openEditModal(asset: AssetRow) {
    setEditingAsset(asset);
    setEditNama(asset.nama_perangkat);
    setEditTipe(asset.tipe);
    setEditRamGb(asset.ram_gb != null ? String(asset.ram_gb) : "");
    setEditSiteId(asset.site_id ?? "");
    setEditPemegang(asset.pemegang_nama ?? "");
    setEditAnydesk(asset.anydesk_id ?? "");
    setEditUv(asset.uv_id ?? "");
    setEditStatus(asset.status);
  }

  async function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingAsset) return;
    setEditBusy(true);
    try {
      const res = await fetch(`/api/aset/${encodeURIComponent(editingAsset.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama_perangkat: editNama,
          tipe: editTipe,
          ram_gb: editRamGb === "" ? null : Number(editRamGb),
          site_id: editSiteId || null,
          pemegang_nama: editPemegang || null,
          anydesk_id: editAnydesk || null,
          uv_id: editUv || null,
          status: editStatus,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Gagal memperbarui aset.");
      toast(`Data aset ${editingAsset.nomor_aset} diperbarui.`, "success");
      setEditingAsset(null);
      router.refresh();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Gagal memperbarui aset.",
        "error",
      );
    } finally {
      setEditBusy(false);
    }
  }

  const visible = assets.filter((a) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      a.nomor_aset.toLowerCase().includes(q) ||
      a.nama_perangkat.toLowerCase().includes(q) ||
      (a.pemegang_nama ?? "").toLowerCase().includes(q)
    );
  });

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/aset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nomor_aset: nomorAset,
          nama_perangkat: namaPerangkat,
          tipe,
          ram_gb: ramGb === "" ? null : Number(ramGb),
          site_id: siteId || null,
          pemegang_nama: pemegangNama || null,
          anydesk_id: anydeskId || null,
          uv_id: uvId || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Gagal menambah aset.");
      setNomorAset("");
      setNamaPerangkat("");
      setRamGb("");
      setPemegangNama("");
      setAnydeskId("");
      setUvId("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambah aset.");
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/aset/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Gagal mengubah status aset.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah status.");
    } finally {
      setBusy(false);
    }
  }

  function handleDownloadTemplate() {
    const blob = new Blob([buildAssetCsvTemplate()], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "template-aset-debito-jogja.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleCsvFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setCsvNotice(null);
    setCsvErrors([]);
  }

  async function handleCsvImport(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCsvImporting(true);
    setError(null);
    setCsvNotice(null);
    setCsvErrors([]);
    try {
      const res = await fetch("/api/aset/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csv: csvText,
          site_id: siteId || null,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        importedCount?: number;
        errors?: string[];
      };
      if (!res.ok) {
        if (data.errors?.length) setCsvErrors(data.errors);
        throw new Error(data.error ?? "Gagal mengimpor CSV aset.");
      }
      setCsvNotice(
        `Berhasil mengimpor atau memperbarui ${data.importedCount ?? 0} data aset.`,
      );
      if (data.errors?.length) {
        setCsvErrors(data.errors);
      } else {
        setCsvText("");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengimpor CSV.");
    } finally {
      setCsvImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--muted)] tabular-nums">
          Total terdaftar: <strong>{assets.length}</strong> aset perangkat
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              window.location.assign("/api/aset/export");
            }}
            className="inline-flex min-h-9 items-center rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            Export CSV Aset
          </button>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="min-h-9 rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            Unduh Template CSV
          </button>
          <button
            type="button"
            onClick={() => setCsvOpen((prev) => !prev)}
            className="min-h-9 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
          >
            {csvOpen ? "Tutup Import CSV" : "Import Massal CSV"}
          </button>
        </div>
      </div>

      {csvOpen && (
        <form
          onSubmit={handleCsvImport}
          className="space-y-3 rounded-xl border border-blue-200 bg-[var(--surface)] p-5 shadow-xs"
        >
          <div>
            <h2 className="text-base font-semibold text-[var(--foreground)]">
              Import Massal Inventaris Aset (CSV)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Unggah file .csv atau tempel langsung isi CSV (maksimal 500 baris per batch). Nomor aset yang sudah ada akan diperbarui otomatis.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="aset-csv-file" className="mb-1 block text-xs font-medium text-[var(--muted)]">
                Pilih Berkas CSV
              </label>
              <input
                id="aset-csv-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleCsvFileChange(e)}
                className="w-full rounded-lg border px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label htmlFor="aset-csv-site" className="mb-1 block text-xs font-medium text-[var(--muted)]">
                Site Default Import
              </label>
              <select
                id="aset-csv-site"
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                className="w-full rounded-lg border px-3 py-1.5 text-sm"
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="aset-csv-text" className="mb-1 block text-xs font-medium text-[var(--muted)]">
              Pratinjau / Konten CSV
            </label>
            <textarea
              id="aset-csv-text"
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="nomor_aset,nama_perangkat,tipe,ram_gb,pemegang_nama,anydesk_id,uv_id,status"
              required
              className="w-full rounded-lg border px-3 py-2 font-mono text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={csvImporting || !csvText.trim()}
              className="min-h-9 rounded-lg bg-[#1d4ed8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
            >
              {csvImporting ? "Mengimpor" : "Proses Import CSV"}
            </button>
            {csvNotice && (
              <span role="status" className="text-xs font-medium text-emerald-800">
                {csvNotice}
              </span>
            )}
          </div>
          {csvErrors.length > 0 && (
            <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {csvErrors.slice(0, 8).map((errMsg, idx) => (
                <li key={idx}>{errMsg}</li>
              ))}
            </ul>
          )}
        </form>
      )}

      <form
        onSubmit={handleCreate}
        className="space-y-3 rounded-xl border bg-[var(--surface)] p-5 shadow-xs"
      >
        <h2 className="text-base font-semibold text-[var(--foreground)]">
          Tambah Aset Baru
        </h2>
        <div className="grid gap-3 sm:grid-cols-4">
          <input
            aria-label="Nomor aset baru"
            value={nomorAset}
            onChange={(e) => setNomorAset(e.target.value)}
            placeholder="Nomor Aset (unik)"
            required
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <input
            aria-label="Model atau nama perangkat baru"
            value={namaPerangkat}
            onChange={(e) => setNamaPerangkat(e.target.value)}
            placeholder="Model / Nama Perangkat"
            required
            className="rounded-lg border px-3 py-2 text-sm sm:col-span-2"
          />
          <select
            aria-label="Tipe perangkat"
            value={tipe}
            onChange={(e) => setTipe(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            <option value="laptop">Laptop</option>
            <option value="pc">PC</option>
            <option value="hp">Handphone</option>
            <option value="printer">Printer</option>
            <option value="jaringan">Jaringan</option>
            <option value="lainnya">Lainnya</option>
          </select>
        </div>
        <div className="grid gap-3 sm:grid-cols-5">
          <input
            aria-label="Kapasitas RAM dalam GB"
            type="number"
            min={1}
            max={1024}
            value={ramGb}
            onChange={(e) => setRamGb(e.target.value)}
            placeholder="RAM (GB)"
            className="rounded-lg border px-3 py-2 text-sm tabular-nums"
          />
          <input
            aria-label="Nama pemegang perangkat"
            value={pemegangNama}
            onChange={(e) => setPemegangNama(e.target.value)}
            placeholder="Pemegang"
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <input
            aria-label="ID AnyDesk statis"
            value={anydeskId}
            onChange={(e) => setAnydeskId(e.target.value)}
            placeholder="ID AnyDesk"
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <input
            aria-label="ID UltraViewer statis"
            value={uvId}
            onChange={(e) => setUvId(e.target.value)}
            placeholder="ID UV"
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <select
            aria-label="Site perangkat"
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nama}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="min-h-9 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
        >
          {busy ? "Menyimpan" : "Tambah Aset"}
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <input
        aria-label="Cari aset"
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Cari nomor aset, perangkat, atau pemegang"
        className="w-full rounded-lg border px-3 py-2 text-sm"
      />

      <div className="overflow-x-auto rounded-xl border bg-[var(--surface)] shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-[var(--muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">Nomor Aset</th>
              <th className="px-4 py-3 font-medium">Perangkat</th>
              <th className="px-4 py-3 font-medium">RAM</th>
              <th className="px-4 py-3 font-medium">Pemegang</th>
              <th className="px-4 py-3 font-medium">Remote ID</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {visible.map((a) => (
              <tr key={a.id} className="hover:bg-[var(--surface-muted)]">
                <td className="px-4 py-3 font-mono text-xs font-medium text-[var(--foreground)]">
                  <button
                    type="button"
                    onClick={() => void openHistory(a)}
                    className="text-left font-semibold text-blue-700 hover:underline"
                  >
                    {a.nomor_aset}
                  </button>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-[var(--foreground)]">
                    {a.nama_perangkat}
                  </div>
                  <div className="text-xs capitalize text-[var(--muted)]">
                    {a.tipe}
                  </div>
                </td>
                <td className="px-4 py-3 tabular-nums">
                  {a.ram_gb != null ? `${a.ram_gb} GB` : "-"}
                  {a.ram_gb != null && a.ram_gb <= 4 && (
                    <span className="ml-1.5 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-800">
                      Upgrade RAM
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-[var(--secondary)]">
                  {a.pemegang_nama ?? "-"}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[var(--muted)]">
                  {a.anydesk_id ? `AD: ${a.anydesk_id}` : ""}
                  {a.anydesk_id && a.uv_id ? " · " : ""}
                  {a.uv_id ? `UV: ${a.uv_id}` : ""}
                  {!a.anydesk_id && !a.uv_id ? "-" : ""}
                </td>
                <td className="px-4 py-3">
                  <select
                    aria-label={`Status aset ${a.nomor_aset}`}
                    value={a.status}
                    disabled={busy}
                    onChange={(e) => void updateStatus(a.id, e.target.value)}
                    className="rounded-lg border px-2 py-1 text-xs"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="perbaikan">Perbaikan</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void openHistory(a)}
                      className="rounded-lg border bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                    >
                      Riwayat
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(a)}
                      className="rounded-lg border bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                    >
                      Edit
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[var(--muted)]">
                  Belum ada data aset yang cocok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {historyAsset && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Riwayat servis ${historyAsset.nomor_aset}`}
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setHistoryAsset(null)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l bg-[var(--surface)] shadow-xl">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <p className="font-mono text-xs font-semibold text-blue-700">
                  {historyAsset.nomor_aset}
                </p>
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  Riwayat Servis: {historyAsset.nama_perangkat}
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Pemegang: {historyAsset.pemegang_nama ?? "-"} · RAM:{" "}
                  {historyAsset.ram_gb != null ? `${historyAsset.ram_gb} GB` : "-"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryAsset(null)}
                className="min-h-8 rounded-lg border bg-[var(--surface)] px-3 py-1 text-xs font-medium hover:bg-[var(--surface-muted)]"
              >
                Tutup
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {historyLoading ? (
                <div className="space-y-2 animate-pulse">
                  <div className="h-20 rounded-xl bg-[var(--surface-muted)]" />
                  <div className="h-20 rounded-xl bg-[var(--surface-muted)]" />
                </div>
              ) : historyError ? (
                <p role="alert" className="text-sm text-red-700">
                  {historyError}
                </p>
              ) : historyTickets.length === 0 ? (
                <p className="rounded-xl border border-dashed bg-[var(--surface-muted)] p-5 text-center text-sm text-[var(--muted)]">
                  Belum ada riwayat tiket perbaikan untuk aset ini.
                </p>
              ) : (
                <>
                  <p className="text-xs font-semibold text-[var(--secondary)]">
                    Total {historyTickets.length} tiket tercatat pada perangkat ini
                  </p>
                  <ul className="space-y-3">
                    {historyTickets.map((t) => (
                      <li
                        key={t.id}
                        className="space-y-1.5 rounded-xl border bg-[var(--surface-muted)] p-3.5 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            href={`/tiket/${t.id}`}
                            className="font-mono text-xs font-semibold text-blue-700 hover:underline"
                          >
                            {t.nomor_tiket}
                          </Link>
                          <div className="flex items-center gap-1.5">
                            <PrioritasBadge prioritas={t.prioritas} />
                            <StatusBadge status={t.status} />
                          </div>
                        </div>
                        <p className="font-medium text-[var(--foreground)]">
                          {t.kategori}
                        </p>
                        <p className="line-clamp-2 text-xs text-[var(--secondary)]">
                          {t.deskripsi}
                        </p>
                        {t.catatan_solusi && (
                          <p className="rounded border bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--secondary)]">
                            Solusi: {t.catatan_solusi}
                          </p>
                        )}
                        <p className="tabular-nums text-[11px] text-[var(--muted)]">
                          Masuk: {formatDate(t.dibuat_pada)}
                          {t.selesai_pada ? ` · Selesai: ${formatDate(t.selesai_pada)}` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {editingAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Edit aset ${editingAsset.nomor_aset}`}
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => {
              if (!editBusy) setEditingAsset(null);
            }}
          />
          <form
            onSubmit={handleSaveEdit}
            className="relative z-10 w-full max-w-lg space-y-4 rounded-xl border bg-[var(--surface)] p-6 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-semibold text-blue-700">
                  {editingAsset.nomor_aset}
                </p>
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  Edit Data Inventaris Aset
                </h2>
              </div>
              <button
                type="button"
                disabled={editBusy}
                onClick={() => setEditingAsset(null)}
                className="text-xs font-medium text-[var(--muted)] hover:underline"
              >
                Tutup
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="edit-asset-name" className="mb-1 block text-xs font-medium text-[var(--secondary)]">
                  Nama / Model Perangkat
                </label>
                <input
                  id="edit-asset-name"
                  required
                  value={editNama}
                  onChange={(e) => setEditNama(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-asset-type" className="mb-1 block text-xs font-medium text-[var(--secondary)]">
                  Tipe Perangkat
                </label>
                <select
                  id="edit-asset-type"
                  value={editTipe}
                  onChange={(e) => setEditTipe(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                >
                  <option value="laptop">Laptop</option>
                  <option value="pc">PC</option>
                  <option value="hp">Handphone</option>
                  <option value="printer">Printer</option>
                  <option value="jaringan">Jaringan</option>
                  <option value="lainnya">Lainnya</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-asset-ram" className="mb-1 block text-xs font-medium text-[var(--secondary)]">
                  RAM (GB)
                </label>
                <input
                  id="edit-asset-ram"
                  type="number"
                  min={1}
                  max={1024}
                  value={editRamGb}
                  onChange={(e) => setEditRamGb(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="edit-asset-holder" className="mb-1 block text-xs font-medium text-[var(--secondary)]">
                  Pemegang
                </label>
                <input
                  id="edit-asset-holder"
                  value={editPemegang}
                  onChange={(e) => setEditPemegang(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-asset-site" className="mb-1 block text-xs font-medium text-[var(--secondary)]">
                  Site
                </label>
                <select
                  id="edit-asset-site"
                  value={editSiteId}
                  onChange={(e) => setEditSiteId(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                >
                  <option value="">Tidak ditentukan</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="edit-asset-anydesk" className="mb-1 block text-xs font-medium text-[var(--secondary)]">
                  ID AnyDesk Statis
                </label>
                <input
                  id="edit-asset-anydesk"
                  value={editAnydesk}
                  onChange={(e) => setEditAnydesk(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="edit-asset-uv" className="mb-1 block text-xs font-medium text-[var(--secondary)]">
                  ID UltraViewer Statis
                </label>
                <input
                  id="edit-asset-uv"
                  value={editUv}
                  onChange={(e) => setEditUv(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="edit-asset-status" className="mb-1 block text-xs font-medium text-[var(--secondary)]">
                  Status Aset
                </label>
                <select
                  id="edit-asset-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                >
                  <option value="aktif">Aktif</option>
                  <option value="perbaikan">Perbaikan</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={editBusy}
                onClick={() => setEditingAsset(null)}
                className="min-h-9 rounded-lg border bg-[var(--surface)] px-4 py-1.5 text-sm font-medium hover:bg-[var(--surface-muted)]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={editBusy}
                className="min-h-9 rounded-lg bg-[#1d4ed8] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
              >
                {editBusy ? "Menyimpan" : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
