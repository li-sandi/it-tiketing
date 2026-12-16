"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CategoryGroupSelector, {
  type CategoryOption,
} from "@/components/tiket/CategoryGroupSelector";
import HandlingChoice, { defaultHandling } from "@/components/tiket/HandlingChoice";
import PriorityPreviewBanner from "@/components/tiket/PriorityPreviewBanner";
import RemoteCredentialFields from "@/components/tiket/RemoteCredentialFields";
import SelfCheckPanel from "@/components/tiket/SelfCheckPanel";
import ImageDropzone from "@/components/ui/ImageDropzone";
import { parseAturanKenaikan } from "@/lib/prioritas";
import {
  formatProcurementEstimate,
  resolveInitialTicketStockState,
  type InventoryStockItem,
} from "@/lib/stok";

const MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024;
const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

async function hasSupportedImageSignature(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (
    file.type === "image/jpeg" &&
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return true;
  }
  if (
    file.type === "image/png" &&
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return true;
  }
  if (file.type === "image/gif" && bytes.length >= 6) {
    const signature = String.fromCharCode(...bytes.subarray(0, 6));
    return signature === "GIF87a" || signature === "GIF89a";
  }
  return (
    file.type === "image/webp" &&
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
  );
}

export default function TicketForm({
  categories,
  siteId,
  jumlahUserSite,
  stocks = [],
}: {
  categories: CategoryOption[];
  siteId: string | null;
  jumlahUserSite: number;
  stocks?: InventoryStockItem[];
}) {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [jumlahUser, setJumlahUser] = useState<number | "">("");
  const [jumlahTask, setJumlahTask] = useState<number | "">("");
  const [nomorAset, setNomorAset] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [penanganan, setPenanganan] = useState<"remote" | "onsite">("onsite");
  const [anydeskId, setAnydeskId] = useState("");
  const [anydeskPassword, setAnydeskPassword] = useState("");
  const [uvId, setUvId] = useState("");
  const [uvPassword, setUvPassword] = useState("");
  const [remoteFile, setRemoteFile] = useState<File | null>(null);
  const [ramWarning, setRamWarning] = useState<{
    ramGb: number;
    assetName: string | null;
  } | null>(null);
  const [requestUpgradeRam, setRequestUpgradeRam] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [createdTicketId, setCreatedTicketId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const shouldResetRef = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  // Pesan error ada di dekat tombol Kirim; gulir ke sana supaya terlihat.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [error]);

  const resetFormState = useCallback(() => {
    setCategoryId("");
    setDeskripsi("");
    setJumlahUser("");
    setJumlahTask("");
    setNomorAset("");
    setFile(null);
    setPenanganan("onsite");
    setAnydeskId("");
    setAnydeskPassword("");
    setUvId("");
    setUvPassword("");
    setRemoteFile(null);
    setRamWarning(null);
    setRequestUpgradeRam(false);
    setError(null);
    setNotice(null);
    setCreatedTicketId(null);
    setLoading(false);
    formRef.current?.reset();
  }, []);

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

  const kategori = categories.find((category) => category.id === categoryId);
  const aturan = parseAturanKenaikan(kategori?.prioritas_naik);
  const stocksByKode = Object.fromEntries(stocks.map((s) => [s.kode, s]));
  const stockCheck = resolveInitialTicketStockState(
    kategori?.stock_kode,
    stocksByKode,
  );
  const needsAffectedUsers =
    aturan?.tipe === "persen_site" ||
    aturan?.tipe === "jumlah_user" ||
    (kategori?.nama ?? "").startsWith("Internet lambat") ||
    (kategori?.nama ?? "").startsWith("Masalah VPN");
  const needsTaskCount = aturan?.tipe === "jumlah_task";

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

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!kategori) {
      setError("Pilih dulu jenis masalahnya.");
      return;
    }
    if (deskripsi.trim().length < 5) {
      setError("Ceritakan masalahnya minimal 5 huruf.");
      return;
    }

    if (needsAffectedUsers && (jumlahUser === "" || jumlahUser < 1)) {
      setError("Isi berapa orang yang ikut terdampak (minimal 1).");
      return;
    }
    if (
      needsTaskCount &&
      (jumlahTask === "" ||
        !Number.isSafeInteger(jumlahTask) ||
        jumlahTask < 1 ||
        jumlahTask > 100_000)
    ) {
      setError("Masukkan jumlah task antara 1 sampai 100.000.");
      return;
    }

    if (kategori.butuh_foto && !file) {
      setError("Masalah ini perlu foto atau screenshot. Silakan lampirkan satu.");
      return;
    }
    if (
      file &&
      (!IMAGE_EXTENSIONS[file.type] || file.size > MAX_ATTACHMENT_SIZE)
    ) {
      setError(
        !IMAGE_EXTENSIONS[file.type]
          ? "File harus berupa gambar JPEG, PNG, WebP, atau GIF."
          : "Ukuran file maksimal 5 MB.",
      );
      return;
    }
    if (file && !(await hasSupportedImageSignature(file))) {
      setError("Isi file tidak cocok dengan format gambar yang dipilih.");
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);

    let ticket: { id: string; status: string };
    try {
      const createResponse = await fetch("/api/tiket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteId,
          categoryId: kategori.id,
          deskripsi: deskripsi.trim(),
          jumlahUserTerdampak: typeof jumlahUser === "number" ? jumlahUser : null,
          jumlahTask: typeof jumlahTask === "number" ? jumlahTask : null,
          nomorAset: nomorAset.trim() || null,
          penanganan,
          rekomendasiUpgradeRam: requestUpgradeRam,
        }),
      });
      const createResult = (await createResponse.json()) as {
        id?: string;
        status?: string;
        error?: string;
      };
      if (!createResponse.ok || !createResult.id) {
        setError(`Gagal membuat tiket: ${createResult.error ?? "Respons tiket kosong."}`);
        setLoading(false);
        return;
      }
      ticket = { id: createResult.id, status: createResult.status ?? "baru" };
    } catch {
      setError("Gagal membuat tiket: tidak dapat menghubungi server.");
      setLoading(false);
      return;
    }

    const postCreateWarnings: string[] = [];

    const uploads: Array<{ file: File; jenis: "foto" | "foto_remote" }> = [];
    if (file) uploads.push({ file, jenis: "foto" });
    const isRemote = penanganan === "remote";
    if (remoteFile && isRemote) uploads.push({ file: remoteFile, jenis: "foto_remote" });

    for (const item of uploads) {
      try {
        const attachmentForm = new FormData();
        attachmentForm.set("ticketId", ticket.id);
        attachmentForm.set("jenis", item.jenis);
        attachmentForm.set("file", item.file);
        const uploadResponse = await fetch("/api/tiket/lampiran", {
          method: "POST",
          body: attachmentForm,
        });
        const uploadResult = (await uploadResponse.json()) as {
          error?: string;
        };
        if (!uploadResponse.ok) {
          postCreateWarnings.push(
            uploadResult.error ?? "Upload lampiran gagal.",
          );
        }
      } catch {
        postCreateWarnings.push(
          "Tidak dapat menghubungi layanan upload lampiran.",
        );
      }
    }

    if (
      isRemote &&
      (anydeskId.trim() ||
        anydeskPassword.trim() ||
        uvId.trim() ||
        uvPassword.trim())
    ) {
      try {
        const credResponse = await fetch("/api/tiket/remote-credentials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticketId: ticket.id,
            anydeskId: anydeskId.trim(),
            anydeskPassword: anydeskPassword.trim(),
            uvId: uvId.trim(),
            uvPassword: uvPassword.trim(),
          }),
        });
        const credResult = (await credResponse.json()) as { error?: string };
        if (!credResponse.ok) {
          postCreateWarnings.push(
            credResult.error ?? "Kredensial remote gagal disimpan.",
          );
        }
      } catch {
        postCreateWarnings.push(
          "Tidak dapat menghubungi layanan penyimpanan kredensial remote.",
        );
      }
    }

    try {
      const notificationResponse = await fetch("/api/notif/tiket-baru", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId: ticket.id }),
      });
      const notificationResult = (await notificationResponse.json()) as {
        error?: string;
        warnings?: string[];
      };

      if (!notificationResponse.ok || notificationResult.warnings?.length) {
        postCreateWarnings.push(
          notificationResult.warnings?.join("; ") ??
            notificationResult.error ??
            "Notifikasi tiket baru gagal dikirim.",
        );
      }
    } catch {
      postCreateWarnings.push("Tidak dapat menghubungi layanan notifikasi.");
    }

    if (postCreateWarnings.length > 0) {
      shouldResetRef.current = true;
      setCreatedTicketId(ticket.id);
      setNotice(`Tiket dibuat, tetapi ${postCreateWarnings.join("; ")}.`);
      setLoading(false);
      return;
    }

    shouldResetRef.current = true;
    resetFormState();
    router.push(
      ticket.status === "menunggu_pengadaan" ? `/tiket/${ticket.id}` : "/tiket",
    );
    router.refresh();
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
      <CategoryGroupSelector
        categories={categories}
        selectedCategoryId={categoryId}
        selectId="category"
        onSelectCategory={(nextId) => {
          setCategoryId(nextId);
          setJumlahUser("");
          setJumlahTask("");
          setNomorAset("");
          setFile(null);
          setError(null);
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

      {kategori && (
        <PriorityPreviewBanner
          prioritasDefault={kategori.prioritas_default}
          prioritasNaik={kategori.prioritas_naik}
          jumlahUserTerdampak={
            typeof jumlahUser === "number" ? jumlahUser : undefined
          }
          jumlahUserSite={jumlahUserSite}
          jumlahTaskVendor={
            typeof jumlahTask === "number" ? jumlahTask : undefined
          }
        />
      )}

      {kategori?.stock_kode && (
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
                Tiket tetap dibuat dan otomatis masuk status{" "}
                <strong>Menunggu Pengadaan</strong> dengan estimasi pengadaan{" "}
                <strong>
                  {formatProcurementEstimate(stockCheck.estimasiPengadaan) ??
                    "bulan depan"}
                </strong>
                . SLA dijeda sampai stok tersedia dari pengadaan bulan depan.
              </p>
            </>
          ) : (
            <p className="text-xs font-semibold">
              Stok {stockCheck.stockNama} tersedia ({stockCheck.availableCount}{" "}
              unit) - IT dapat langsung menindaklanjuti tiket ini.
            </p>
          )}
        </div>
      )}

      <div>
        <label htmlFor="description" className="mb-1 block text-sm font-medium">
          Ceritakan masalahnya
        </label>
        <textarea
          id="description"
          placeholder="Contoh: Sejak pagi headset tidak ada suara saat telepon. Sudah dicabut-colok tapi tetap sama."
          value={deskripsi}
          onChange={(event) => setDeskripsi(event.target.value)}
          required
          minLength={5}
          rows={4}
          className="w-full rounded border px-3 py-2"
        />
        <p className="mt-1 text-xs text-[var(--secondary)]">
          Isi keluhan dipakai untuk mencari panduan yang cocok, termasuk lewat AI (Google Gemini). Jangan tulis password atau nomor pribadi di sini.
        </p>
      </div>

      <SelfCheckPanel
        categoryId={categoryId}
        grup={kategori?.grup}
        deskripsi={deskripsi}
      />

      {needsAffectedUsers && (
        <div>
          <label htmlFor="affected-users" className="mb-1 block text-sm font-medium">
            Berapa orang yang mengalami masalah yang sama?
          </label>
          <input
            id="affected-users"
            type="number"
            min={1}
            value={jumlahUser}
            onChange={(event) =>
              setJumlahUser(
                event.target.value === "" ? "" : Number(event.target.value),
              )
            }
            required
            className="w-full rounded border px-3 py-2"
          />
        </div>
      )}

      {needsTaskCount && (
        <div>
          <label htmlFor="task-count" className="mb-1 block text-sm font-medium">
            Berapa jumlah task (akun) yang diaktifkan atau dinonaktifkan?
          </label>
          <input
            id="task-count"
            type="number"
            min={1}
            max={100_000}
            value={jumlahTask}
            onChange={(event) =>
              setJumlahTask(
                event.target.value === "" ? "" : Number(event.target.value),
              )
            }
            required
            className="w-full rounded border px-3 py-2"
          />
        </div>
      )}

      {kategori?.butuh_aset && (
        <div>
          <label htmlFor="asset-number" className="mb-1 block text-sm font-medium">
            Nomor aset perangkat
          </label>
          <input
            id="asset-number"
            type="text"
            value={nomorAset}
            onChange={(event) => setNomorAset(event.target.value)}
            required
            className="w-full rounded border px-3 py-2"
          />
          <p className="mt-1 text-xs text-[var(--muted)]">
            Lihat stiker nomor aset di bagian depan laptop Anda, lalu ketik kodenya.
            Kalau stikernya tidak ada, tanyakan ke tim IT.
          </p>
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

      {kategori?.butuh_foto && (
        <div>
          <ImageDropzone
            key={categoryId}
            id="ticket-photo"
            label="Foto / screenshot masalah (wajib, maks 5 MB)"
            helperText="Ketuk untuk memilih foto dari HP. Di komputer bisa juga seret file atau tempel screenshot (Ctrl+V)."
            files={file ? [file] : []}
            onChange={(nextFiles) => setFile(nextFiles[0] ?? null)}
            maxFiles={1}
            maxSizeMB={5}
            required
            enableGlobalPaste
          />
        </div>
      )}

      {kategori && (
        <HandlingChoice
          name="penanganan"
          bisaRemote={kategori.bisa_remote}
          value={penanganan}
          onChange={setPenanganan}
        />
      )}

      <RemoteCredentialFields
        hidden={!kategori || penanganan !== "remote"}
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

      {error && (
        <p
          ref={errorRef}
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-amber-700">
          {notice}
        </p>
      )}

      {createdTicketId ? (
        <Link
          href={`/tiket/${createdTicketId}`}
          className="block text-sm font-medium text-blue-700 underline"
        >
          Buka tiket yang sudah dibuat
        </Link>
      ) : (
        <button
          type="submit"
          disabled={loading}
          className="min-h-10 w-full rounded-lg bg-[#1d4ed8] py-2 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
        >
          {loading ? "Mengirim" : "Kirim Tiket"}
        </button>
      )}
    </form>
  );
}
