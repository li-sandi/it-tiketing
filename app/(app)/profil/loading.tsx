export default function ProfilLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-32 rounded-xl border bg-[var(--surface)]" />
      <div className="h-52 rounded-xl border bg-[var(--surface)]" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-44 rounded-xl border bg-[var(--surface)]" />
        <div className="h-44 rounded-xl border bg-[var(--surface)]" />
      </div>
    </div>
  );
}
