"use client";

type Handling = "remote" | "onsite";

export function defaultHandling(bisaRemote: boolean | undefined): Handling {
  // Kebijakan IT: kalau masalahnya bisa ditangani lewat remote, remote
  // diutamakan walaupun pelapor satu kantor dengan tim IT.
  return bisaRemote ? "remote" : "onsite";
}

export default function HandlingChoice({
  name,
  bisaRemote,
  value,
  onChange,
}: {
  name: string;
  bisaRemote: boolean;
  value: Handling;
  onChange: (value: Handling) => void;
}) {
  if (!bisaRemote) {
    return (
      <div className="rounded-lg border bg-[var(--surface-muted)] px-3 py-2.5 text-sm text-[var(--secondary)]">
        <span className="font-medium text-[var(--foreground)]">Cara penanganan:</span>{" "}
        teknisi IT akan datang ke meja Anda.
      </div>
    );
  }

  const options: Array<{ value: Handling; title: string; hint: string }> = [
    {
      value: "remote",
      title: "Dibantu dari jarak jauh (disarankan)",
      hint: "IT memperbaiki langsung dari komputernya lewat AnyDesk/UltraViewer. Lebih cepat.",
    },
    {
      value: "onsite",
      title: "Teknisi datang ke meja",
      hint: "Pilih ini kalau laptop tidak bisa menyala atau masalahnya di perangkat fisik.",
    },
  ];

  return (
    <fieldset>
      <legend className="mb-1.5 block text-sm font-medium">Cara penanganan</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <label
              key={option.value}
              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm ${
                selected
                  ? "border-[#1d4ed8] bg-blue-50 text-blue-950"
                  : "bg-[var(--surface)] hover:bg-[var(--surface-muted)]"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
                className="mt-0.5 size-4 shrink-0"
              />
              <span>
                <span className="block font-semibold">{option.title}</span>
                <span className="mt-0.5 block text-xs text-[var(--secondary)]">
                  {option.hint}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
