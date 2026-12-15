"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CategoryGroupSelector, {
  type CategoryOption,
} from "@/components/tiket/CategoryGroupSelector";
import HandlingChoice, { defaultHandling } from "@/components/tiket/HandlingChoice";
import PriorityPreviewBanner from "@/components/tiket/PriorityPreviewBanner";
import RemoteCredentialFields from "@/components/tiket/RemoteCredentialFields";
import SelfCheckPanel from "@/components/tiket/SelfCheckPanel";
import TurnstileWidget from "@/components/tiket/TurnstileWidget";
import {
  SelfHelpConfirmDialog,
  SelfHelpIntroDialog,
} from "@/components/tiket/SelfHelpDialogs";
import ImageDropzone from "@/components/ui/ImageDropzone";
import { isValidEmployeeId, normalizeEmployeeId } from "@/lib/karyawan";
import { parseAturanKenaikan } from "@/lib/prioritas";
import { saveRecentTicket } from "@/lib/recent-tickets";
import {
  formatProcurementEstimate,
  resolveInitialTicketStockState,
  type InventoryStockItem,
} from "@/lib/stok";

type Site = { id: string; nama: string; jumlah_user: number };
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export default function PublicTicketForm({
  categories,
  sites,
  stocks = [],
  queueStatus = null,
  turnstileSiteKey = null,
}: {
  categories: CategoryOption[];
  sites: Site[];
  stocks?: InventoryStockItem[];
  queueStatus?: string | null;
  turnstileSiteKey?: string | null;
}) {
  const router = useRouter();
  const singleSite = sites.length === 1 ? sites[0] : null;
  const [nama, setNama] = useState("");
  const [idKaryawan, setIdKaryawan] = useState("");
  const [kontak, setKontak] = useState("");
  const [siteId, setSiteId] = useState(singleSite?.id ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [jumlahUser, setJumlahUser] = useState("");
  const [jumlahTask, setJumlahTask] = useState("");
  const [nomorAset, setNomorAset] = useState("");
  const [penanganan, setPenanganan] = useState<"onsite" | "remote">("onsite");
  const [anydeskId, setAnydeskId] = useState("");
  const [anydeskPassword, setAnydeskPassword] = useState("");
  const [uvId, setUvId] = useState("");
  const [uvPassword, setUvPassword] = useState("");
  const [remoteFile, setRemoteFile] = useState<File | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [ramWarning, setRamWarning] = useState<{
    ramGb: number;
    assetName: string | null;
  } | null>(null);
  const [requestUpgradeRam, setRequestUpgradeRam] = useState(false);
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  // Popup "atasi sendiri" tampil otomatis tiap kali halaman Lapor dibuka.
  const [introOpen, setIntroOpen] = useState(true);
  // Popup checklist tampil setelah isian lolos cek, sebelum tiket dikirim.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const shouldResetRef = useRef(false);

  const resetFormState = useCallback(() => {
    setNama("");
    setIdKaryawan("");
    setKontak("");
    setSiteId(singleSite?.id ?? "");
    setCategoryId("");
    setDeskripsi("");
    setJumlahUser("");
    setJumlahTask("");
    setNomorAset("");
    setPenanganan("onsite");
    setAnydeskId("");
    setAnydeskPassword("");
    setUvId("");
    setUvPassword("");
    setRemoteFile(null);
    setFile(null);
    setRamWarning(null);
    setRequestUpgradeRam(false);
    setError(null);
    setErrorField(null);
    setConfirmOpen(false);
    setLoading(false);
    formRef.current?.reset();
  }, [singleSite?.id]);

  useLayoutEffect(() => {
    return () => {
      if (shouldResetRef.current) {
        shouldResetRef.current = false;
        resetFormState();
      } else {
        setLoading(false);
      }
    };
  }, [resetFormState]);

  const category = categories.find((item) => item.id === categoryId);
  const rule = parseAturanKenaikan(category?.prioritas_naik);
  const needsAffectedUsers =
    rule?.tipe === "persen_site" ||
    rule?.tipe === "jumlah_user" ||
    (category?.nama ?? "").startsWith("Internet lambat") ||
    (category?.nama ?? "").startsWith("Masalah VPN");
  const needsTaskCount = rule?.tipe === "jumlah_task";
  const stocksByKode = Object.fromEntries(stocks.map((s) => [s.kode, s]));
  const stockCheck = category?.stock_kode
    ? resolveInitialTicketStockState(category.stock_kode, stocksByKode)
    : null;

  const handleAssetDetected = useCallback(
    (info: { ramGb: number | null; assetName: string | null }) => {
      if (info.ramGb !== null && info.ramGb <= 4) {
        setRamWarning({ ramGb: info.ramGb, assetName: info.assetName });
      } else {
        setRamWarning(null);
        setRequestUpgradeRam(false);
      }
    },
    [],
  );

  const closeIntro = useCallback(() => setIntroOpen(false), []);
  const cancelConfirm = useCallback(() => setConfirmOpen(false), []);

  // Tampilkan pesan tepat di bawah isian yang bermasalah lalu gulir ke sana,
  // supaya pelapor tidak perlu mencari isian mana yang kurang.
  function fail(message: string, fieldId: string | null = null) {
    setError(message);
    setErrorField(fieldId);
    requestAnimationFrame(() => {
      const message = document.getElementById(
        fieldId ? `${fieldId}-error` : "public-form-error",
      );
      message?.scrollIntoView({ block: "center", behavior: "smooth" });
      if (fieldId) {
        document.getElementById(fieldId)?.focus({ preventScroll: true });
      }
    });
  }

  function fieldError(fieldId: string) {
    if (!error || errorField !== fieldId) return null;
    return (
      <p
        id={`${fieldId}-error`}
        role="alert"
        className="mt-1.5 text-sm font-medium text-red-700"
      >
        {error}
      </p>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    setErrorField(null);

    if (nama.trim().length < 2) return fail("Isi nama lengkap Anda.", "public-name");
    if (!idKaryawan.trim()) return fail("Isi ID karyawan Anda.", "public-employee-id");
    if (!isValidEmployeeId(idKaryawan)) {
      return fail(
        "ID karyawan belum sesuai. Formatnya DB lalu 9 angka, contoh DB250102183.",
        "public-employee-id",
      );
    }
    if (!category) return fail("Pilih dulu jenis masalahnya.", "public-category");
    if (!siteId) return fail("Pilih dulu lokasi kantor Anda.", "public-site");
    if (needsAffectedUsers && (!jumlahUser || Number(jumlahUser) < 1)) {
      return fail("Isi berapa orang yang ikut terdampak (minimal 1).", "public-impact");
    }
    if (
      needsTaskCount &&
      (!jumlahTask ||
        !Number.isSafeInteger(Number(jumlahTask)) ||
        Number(jumlahTask) < 1 ||
        Number(jumlahTask) > 100_000)
    ) {
      return fail("Isi jumlah task antara 1 sampai 100.000.", "public-task-count");
    }
    if (category.butuh_aset && !nomorAset.trim()) {
      return fail("Isi nomor aset perangkat Anda.", "public-asset");
    }
    if (category.butuh_foto && !file) {
      return fail("Masalah ini perlu foto atau screenshot. Silakan lampirkan satu.", "public-photo");
    }
    if (file && !IMAGE_TYPES.includes(file.type)) {
      return fail("File harus berupa gambar (JPG, PNG, WebP, atau GIF).", "public-photo");
    }
    if (file && (file.size === 0 || file.size > MAX_FILE_SIZE)) {
      return fail("Ukuran foto maksimal 5 MB.", "public-photo");
    }

    if (turnstileSiteKey && !captchaToken) {
      return fail("Centang kotak pemeriksaan anti-robot dulu.", "public-captcha");
    }

    // Tiket baru dikirim setelah pelapor mencentang checklist atasi sendiri.
    setConfirmOpen(true);
  }

  async function sendTicket() {
    if (!category || loading) return;
    setConfirmOpen(false);
    setLoading(true);
    const formData = new FormData();
    formData.set("nama", nama);
    formData.set("idKaryawan", normalizeEmployeeId(idKaryawan));
    formData.set("kontak", kontak);
    formData.set("siteId", siteId);
    formData.set("categoryId", categoryId);
    formData.set("deskripsi", deskripsi);
    formData.set("penanganan", penanganan);
    formData.set("jumlahUser", jumlahUser);
    formData.set("jumlahTask", jumlahTask);
    formData.set("nomorAset", nomorAset);
    formData.set("anydeskId", anydeskId);
    // Password remote hanya dikirim kalau pelapor memang memilih remote.
    const isRemote = penanganan === "remote";
    formData.set("anydeskPassword", isRemote ? anydeskPassword : "");
    formData.set("uvId", uvId);
    formData.set("uvPassword", isRemote ? uvPassword : "");
    formData.set("rekomendasiUpgradeRam", String(requestUpgradeRam));
    if (file) formData.set("file", file);
    if (remoteFile && isRemote) formData.set("remoteFile", remoteFile);
    if (captchaToken) formData.set("cf-turnstile-response", captchaToken);

    try {
      const response = await fetch("/api/tiket/publik", {
        method: "POST",
        body: formData,
      });
      const result = (await response.json()) as {
        error?: string;
        token?: string;
        nomorTiket?: string;
        warnings?: string[];
        kunjungan?: { tanggalLabel: string; itNama: string | null } | null;
      };
      if (!response.ok || !result.token) {
        throw new Error(result.error ?? "Gagal membuat tiket.");
      }
      if (result.warnings?.length) {
        console.error("Tiket dibuat dengan peringatan:", result.warnings);
      }
      try {
        saveRecentTicket({
          token: result.token,
          nomorTiket: result.nomorTiket ?? category.nama,
          kategori: category.nama,
        });
      } catch (storageError) {
        console.warn(
          "Token tiket publik tidak dapat disimpan untuk auto-fill:",
          storageError,
        );
      }
      shouldResetRef.current = true;
      resetFormState();
      router.push(`/status/${result.token}?baru=1`);
    } catch (submitError) {
      fail(
        submitError instanceof Error
          ? submitError.message
          : "Tiket belum terkirim. Periksa sambungan internet lalu coba lagi.",
      );
      setLoading(false);
      // Token Turnstile hanya berlaku sekali; minta yang baru.
      if (turnstileSiteKey) setCaptchaResetKey((key) => key + 1);
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
        <span>Masalah umum seperti VPN, MicroSIP, atau browser lambat sering bisa diatasi sendiri.</span>
        <Link href="/panduan" className="font-semibold underline hover:text-blue-950">
          Lihat cara mengatasinya
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="public-name" className="mb-1 block text-sm font-medium">
            Nama lengkap
          </label>
          <input
            id="public-name"
            value={nama}
            onChange={(event) => setNama(event.target.value)}
            maxLength={120}
            required
            autoComplete="name"
            className="w-full rounded border px-3 py-2"
          />
          {fieldError("public-name")}
        </div>
        <div>
          <label htmlFor="public-employee-id" className="mb-1 block text-sm font-medium">
            ID karyawan
          </label>
          <input
            id="public-employee-id"
            value={idKaryawan}
            onChange={(event) => setIdKaryawan(event.target.value)}
            maxLength={20}
            placeholder="Contoh: DB250102183"
            required
            autoComplete="off"
            autoCapitalize="characters"
            aria-describedby="public-employee-id-hint"
            className="w-full rounded border px-3 py-2"
          />
          <p id="public-employee-id-hint" className="mt-1 text-xs text-[var(--muted)]">
            DB lalu 9 angka (tahun dan bulan masuk kerja, lalu nomor urut).
          </p>
          {fieldError("public-employee-id")}
        </div>
      </div>

      <div>
        <label htmlFor="public-contact" className="mb-1 block text-sm font-medium">
          Kontak yang bisa dihubungi (opsional)
        </label>
        <input
          id="public-contact"
          value={kontak}
          onChange={(event) => setKontak(event.target.value)}
          maxLength={200}
          autoComplete="off"
          aria-describedby="public-contact-hint"
          placeholder="Nama DingTalk, No. HP, atau email"
          className="w-full rounded border px-3 py-2"
        />
        <p id="public-contact-hint" className="mt-1 text-xs text-[var(--muted)]">
          Supaya tim IT bisa menghubungi Anda kalau perlu bertanya.
        </p>
      </div>

      {singleSite ? (
        <div className="rounded-lg border bg-[var(--surface-muted)] px-3 py-2 text-sm">
          Lokasi kantor: <strong>{singleSite.nama}</strong>
        </div>
      ) : (
        <div>
          <label htmlFor="public-site" className="mb-1 block text-sm font-medium">
            Lokasi kantor
          </label>
          <select
            id="public-site"
            value={siteId}
            onChange={(event) => setSiteId(event.target.value)}
            required
            className="w-full rounded-lg border px-3 py-2"
          >
            <option value="">Pilih lokasi kantor</option>
            {sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.nama}
              </option>
            ))}
          </select>
          {fieldError("public-site")}
        </div>
      )}

      <CategoryGroupSelector
        categories={categories}
        selectedCategoryId={categoryId}
        selectId="public-category"
        onSelectCategory={(nextId) => {
          setCategoryId(nextId);
          setJumlahUser("");
          setJumlahTask("");
          setNomorAset("");
          setFile(null);
          setPenanganan(
            defaultHandling(categories.find((c) => c.id === nextId)?.bisa_remote),
          );
          setAnydeskId("");
          setAnydeskPassword("");
          setUvId("");
          setUvPassword("");
          setRemoteFile(null);
        }}
      />
      {fieldError("public-category")}

      {category && (
        <PriorityPreviewBanner
          prioritasDefault={category.prioritas_default}
          prioritasNaik={category.prioritas_naik}
          jumlahUserTerdampak={
            jumlahUser ? Number(jumlahUser) : undefined
          }
          jumlahUserSite={
            sites.find((s) => s.id === siteId)?.jumlah_user ?? 400
          }
          jumlahTaskVendor={jumlahTask ? Number(jumlahTask) : undefined}
        />
      )}

      {category?.stock_kode && stockCheck && (
        <div
          className={`rounded-xl border p-3.5 text-sm ${
            stockCheck.needsProcurement
              ? "border-amber-300 bg-amber-50 text-amber-950"
              : "border-emerald-300 bg-emerald-50 text-emerald-950"
          }`}
        >
          {stockCheck.needsProcurement ? (
            <>
              <p className="font-semibold">
                Stok {stockCheck.stockNama} sedang kosong (0 unit)
              </p>
              <p className="mt-0.5 text-xs">
                Tiket tetap dicatat dan otomatis berstatus{" "}
                <strong>Menunggu Pengadaan</strong> dengan estimasi{" "}
                <strong>
                  {formatProcurementEstimate(stockCheck.estimasiPengadaan) ??
                    "bulan depan"}
                </strong>{" "}
                (menunggu pembelian GA/Admin bulan depan).
              </p>
            </>
          ) : (
            <p className="text-xs font-semibold">
              Stok {stockCheck.stockNama} tersedia ({stockCheck.availableCount}{" "}
              unit) - IT dapat segera menindaklanjuti setelah tiket masuk.
            </p>
          )}
        </div>
      )}

      <div>
        <label htmlFor="public-description" className="mb-1 block text-sm font-medium">
          Ceritakan masalahnya
        </label>
        <textarea
          id="public-description"
          value={deskripsi}
          onChange={(event) => setDeskripsi(event.target.value)}
          minLength={5}
          maxLength={5000}
          rows={4}
          required
          placeholder="Contoh: Sejak pagi headset tidak ada suara saat telepon. Sudah dicabut-colok tapi tetap sama."
          className="w-full rounded border px-3 py-2"
        />
        <p className="mt-1 text-xs text-[var(--secondary)]">
          Isi keluhan dipakai untuk mencari panduan yang cocok, termasuk lewat AI (Google Gemini). Jangan tulis password atau nomor pribadi di sini.
        </p>
      </div>

      <SelfCheckPanel
        categoryId={categoryId}
        grup={category?.grup}
        deskripsi={deskripsi}
      />

      {needsAffectedUsers && (
        <div>
          <label htmlFor="public-impact" className="mb-1 block text-sm font-medium">
            Berapa orang yang mengalami masalah yang sama?
          </label>
          <input
            id="public-impact"
            type="number"
            min={1}
            max={1_000_000}
            value={jumlahUser}
            onChange={(event) => setJumlahUser(event.target.value)}
            required
            className="w-full rounded border px-3 py-2"
          />
          <p className="mt-1 text-xs text-[var(--muted)]">
            Kalau hanya Anda sendiri, isi 1.
          </p>
          {fieldError("public-impact")}
        </div>
      )}

      {needsTaskCount && (
        <div>
          <label
            htmlFor="public-task-count"
            className="mb-1 block text-sm font-medium"
          >
            Berapa jumlah task (akun) yang diaktifkan atau dinonaktifkan?
          </label>
          <input
            id="public-task-count"
            type="number"
            min={1}
            max={100_000}
            value={jumlahTask}
            onChange={(event) => setJumlahTask(event.target.value)}
            required
            className="w-full rounded border px-3 py-2"
          />
          {fieldError("public-task-count")}
        </div>
      )}

      {category?.butuh_aset && (
        <div>
          <label htmlFor="public-asset" className="mb-1 block text-sm font-medium">
            Nomor aset perangkat
          </label>
          <input
            id="public-asset"
            value={nomorAset}
            onChange={(event) => setNomorAset(event.target.value)}
            maxLength={120}
            required
            aria-describedby="public-asset-hint"
            className="w-full rounded border px-3 py-2"
          />
          <p id="public-asset-hint" className="mt-1 text-xs text-[var(--muted)]">
            Lihat stiker nomor aset di bagian depan laptop Anda, lalu ketik kodenya.
            Kalau stikernya tidak ada, tanyakan ke tim IT.
          </p>
          {fieldError("public-asset")}
        </div>
      )}

      {ramWarning && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-medium text-amber-950">
            Perangkat {ramWarning.assetName ?? nomorAset} terdeteksi memiliki RAM{" "}
            {ramWarning.ramGb} GB.
          </p>
          <label className="mt-2 flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={requestUpgradeRam}
              onChange={(e) => setRequestUpgradeRam(e.target.checked)}
            />
            Ajukan rekomendasi Upgrade RAM ke GA/Admin sekaligus
          </label>
        </div>
      )}

      {category?.butuh_foto && (
        <div>
          <ImageDropzone
            key={categoryId}
            id="public-photo"
            label="Foto / screenshot masalah (wajib, maks 5 MB)"
            helperText="Ketuk untuk memilih foto dari HP. Di komputer bisa juga seret file atau tempel screenshot (Ctrl+V)."
            files={file ? [file] : []}
            onChange={(nextFiles) => setFile(nextFiles[0] ?? null)}
            maxFiles={1}
            maxSizeMB={5}
            required
            enableGlobalPaste
          />
          {fieldError("public-photo")}
        </div>
      )}

      {category && (
        <HandlingChoice
          name="public-handling"
          bisaRemote={category.bisa_remote}
          value={penanganan}
          onChange={setPenanganan}
        />
      )}

      <RemoteCredentialFields
        hidden={!category || penanganan !== "remote"}
        assetNumber={nomorAset}
        anydeskId={anydeskId}
        anydeskPassword={anydeskPassword}
        uvId={uvId}
        uvPassword={uvPassword}
        remoteFile={remoteFile}
        onAnydeskIdChange={setAnydeskId}
        onAnydeskPasswordChange={setAnydeskPassword}
        onUvIdChange={setUvId}
        onUvPasswordChange={setUvPassword}
        onRemoteFileChange={setRemoteFile}
        onAssetDetected={handleAssetDetected}
      />

      {turnstileSiteKey && (
        <div id="public-captcha" tabIndex={-1}>
          <TurnstileWidget
            siteKey={turnstileSiteKey}
            onToken={setCaptchaToken}
            resetKey={captchaResetKey}
          />
          {fieldError("public-captcha")}
        </div>
      )}

      {error && !errorField && (
        <p
          id="public-form-error"
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
        >
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={loading || categories.length === 0 || sites.length === 0}
        className="min-h-10 w-full rounded-lg bg-[#1d4ed8] py-2 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
      >
        {loading ? "Mengirim tiket..." : "Kirim Tiket"}
      </button>

      <SelfHelpIntroDialog
        open={introOpen}
        onClose={closeIntro}
        queueStatus={queueStatus}
      />
      <SelfHelpConfirmDialog
        open={confirmOpen}
        onCancel={cancelConfirm}
        onConfirm={() => void sendTicket()}
      />
    </form>
  );
}
