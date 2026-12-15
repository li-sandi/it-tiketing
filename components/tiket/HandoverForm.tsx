"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { serahkanTiket } from "@/app/(app)/tiket/[id]/actions";
import { useToast } from "@/components/ui/ToastProvider";

export default function HandoverForm({
  ticketId,
  staff,
}: {
  ticketId: string;
  staff: Array<{ id: string; nama: string }>;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (staff.length === 0) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await serahkanTiket(ticketId, target, note);
      if (result.error) {
        setError(result.error);
        toast(result.error, "error");
        return;
      }
      toast(result.notice ?? "Tiket diserahkan.", "success");
      setOpen(false);
      router.refresh();
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 min-h-10 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-[var(--surface-muted)]"
      >
        Serahkan ke petugas lain
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-2 rounded-xl border bg-[var(--surface-muted)] p-4">
      <label htmlFor="handover-target" className="block text-sm font-medium">
        Serahkan ke
      </label>
      <select
        id="handover-target"
        value={target}
        onChange={(event) => setTarget(event.target.value)}
        required
        className="min-h-10 w-full rounded border px-3 py-2"
      >
        <option value="">Pilih petugas IT</option>
        {staff.map((person) => (
          <option key={person.id} value={person.id}>
            {person.nama}
          </option>
        ))}
      </select>
      <label htmlFor="handover-note" className="block text-sm font-medium">
        Catatan untuk petugas berikutnya (hanya terlihat tim IT)
      </label>
      <textarea
        id="handover-note"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        rows={3}
        maxLength={1000}
        placeholder="Contoh: sudah coba reinstall driver, tinggal cek kabel LAN di meja"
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
          disabled={pending || !target}
          className="min-h-10 rounded-lg bg-[#1d4ed8] px-3 py-2 text-sm font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
        >
          {pending ? "Menyerahkan..." : "Serahkan tiket"}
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
