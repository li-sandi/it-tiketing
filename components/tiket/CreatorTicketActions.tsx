"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  batalkanTiketOlehUser,
  bukaUlangTiketOlehUser,
} from "@/app/(app)/tiket/[id]/actions";
import { useToast } from "@/components/ui/ToastProvider";

const COPY = {
  batal: {
    toggle: "Batalkan tiket",
    hint: "Masalah sudah beres sendiri atau salah kirim? Tiket yang belum diambil IT bisa dibatalkan.",
    label: "Alasan pembatalan",
    placeholder: "Contoh: sudah normal setelah restart",
    submit: "Ya, batalkan tiket",
  },
  buka_ulang: {
    toggle: "Masalah belum beres? Buka lagi",
    hint: "Tiket akan dikembalikan ke petugas yang sama.",
    label: "Apa yang masih bermasalah?",
    placeholder: "Contoh: headset bersuara lagi tapi putus-putus",
    submit: "Buka lagi tiket ini",
  },
} as const;

export default function CreatorTicketActions({
  ticketId,
  mode,
}: {
  ticketId: string;
  mode: keyof typeof COPY;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const copy = COPY[mode];
  const fieldId = `creator-${mode}-reason`;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const action = mode === "batal" ? batalkanTiketOlehUser : bukaUlangTiketOlehUser;
      const result = await action(ticketId, reason);
      if (result.error) {
        setError(result.error);
        toast(result.error, "error");
        return;
      }
      toast(result.notice ?? "Berhasil.", "success");
      setOpen(false);
      setReason("");
      router.refresh();
    });
  }

  if (!open) {
    return (
      <div className="mt-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-10 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-[var(--surface-muted)]"
        >
          {copy.toggle}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-2 rounded-xl border bg-[var(--surface-muted)] p-4">
      <p className="text-sm text-[var(--secondary)]">{copy.hint}</p>
      <label htmlFor={fieldId} className="block text-sm font-medium">
        {copy.label}
      </label>
      <textarea
        id={fieldId}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        rows={3}
        maxLength={1000}
        required
        placeholder={copy.placeholder}
        className="w-full rounded border px-3 py-2"
      />
      {error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="min-h-10 rounded-lg bg-[#1d4ed8] px-3 py-2 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
        >
          {pending ? "Memproses..." : copy.submit}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          disabled={pending}
          className="min-h-10 rounded-lg border px-3 py-2 text-sm"
        >
          Batal
        </button>
      </div>
    </form>
  );
}
