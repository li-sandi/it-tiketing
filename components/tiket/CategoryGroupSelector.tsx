"use client";

import { useState } from "react";
import type { Prioritas } from "@/lib/prioritas";

export type CategoryOption = {
  id: string;
  nama: string;
  grup?: string | null;
  tipe: "insiden" | "permintaan" | "internal";
  prioritas_default: Prioritas;
  prioritas_naik: unknown;
  butuh_aset: boolean;
  butuh_foto: boolean;
  bisa_remote: boolean;
  stock_kode?: string | null;
};

// Nama kelompok di database memakai istilah IT. Di layar pelapor ditampilkan
// dengan bahasa sehari-hari; kelompok baru yang belum dipetakan tampil apa adanya.
const GROUP_LABELS: Record<string, { title: string; hint: string }> = {
  "Network & VPN": {
    title: "Internet, Jaringan & VPN",
    hint: "Internet mati atau lambat, VPN tidak bisa tersambung",
  },
  "Hardware & Periferal": {
    title: "Perangkat & Aksesoris",
    hint: "Headset, mouse, charger, kabel, printer, laptop rusak",
  },
  "Laptop Lifecycle & Performa": {
    title: "Laptop Lemot & Setup Laptop",
    hint: "Laptop lemot atau panas, tambah RAM, siapkan laptop baru",
  },
  "Software & Aplikasi": {
    title: "Aplikasi & Windows",
    hint: "Genesys, MicroSIP, WPS error, instal aplikasi atau Windows",
  },
};

function groupOf(category: CategoryOption) {
  return category.grup?.trim() || "Lainnya";
}

function groupLabel(group: string) {
  return GROUP_LABELS[group] ?? { title: group, hint: "" };
}

export default function CategoryGroupSelector({
  categories,
  selectedCategoryId,
  onSelectCategory,
  selectId,
}: {
  categories: CategoryOption[];
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  selectId: string;
}) {
  const groups = Array.from(new Set(categories.map(groupOf))).sort((a, b) =>
    groupLabel(a).title.localeCompare(groupLabel(b).title, "id"),
  );
  const selected = categories.find((c) => c.id === selectedCategoryId);
  const [openGroup, setOpenGroup] = useState<string | null>(
    selected ? groupOf(selected) : groups.length === 1 ? groups[0] : null,
  );

  if (!openGroup) {
    return (
      <fieldset>
        <legend className="mb-2 block text-sm font-medium text-[var(--foreground)]">
          Masalahnya tentang apa?
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {groups.map((group) => {
            const label = groupLabel(group);
            return (
              <button
                key={group}
                type="button"
                id={group === groups[0] ? selectId : undefined}
                data-category-group={group}
                onClick={() => setOpenGroup(group)}
                className="flex min-h-16 flex-col items-start justify-center rounded-lg border bg-[var(--surface)] px-3.5 py-3 text-left hover:border-[#1d4ed8] hover:bg-[var(--surface-muted)]"
              >
                <span className="text-sm font-semibold text-[var(--foreground)]">
                  {label.title}
                </span>
                {label.hint && (
                  <span className="mt-0.5 text-xs text-[var(--secondary)]">
                    {label.hint}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  }

  const items = categories.filter((c) => groupOf(c) === openGroup);

  return (
    <fieldset>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <legend className="text-sm font-medium text-[var(--foreground)]">
          {groupLabel(openGroup).title}: pilih masalahnya
        </legend>
        {groups.length > 1 && (
          <button
            type="button"
            onClick={() => {
              setOpenGroup(null);
              onSelectCategory("");
            }}
            className="min-h-9 rounded-lg border bg-[var(--surface)] px-3 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            Ganti kelompok
          </button>
        )}
      </div>
      <div className="grid gap-2">
        {items.map((item, index) => {
          const checked = item.id === selectedCategoryId;
          return (
            <label
              key={item.id}
              className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${
                checked
                  ? "border-[#1d4ed8] bg-blue-50 font-semibold text-blue-950"
                  : "bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
              }`}
            >
              <input
                type="radio"
                name={`${selectId}-option`}
                data-category-option=""
                id={index === 0 ? selectId : undefined}
                value={item.id}
                checked={checked}
                onChange={() => onSelectCategory(item.id)}
                className="size-4 shrink-0"
              />
              <span>{item.nama}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
