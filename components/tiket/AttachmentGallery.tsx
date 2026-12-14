"use client";

import { useState } from "react";
import ImageLightbox, { type LightboxImage } from "@/components/ui/ImageLightbox";

export type GalleryAttachment = {
  id: string;
  url: string | null;
  error: string | null;
  caption?: string;
};

export default function AttachmentGallery({
  attachments,
  title = "Lampiran",
}: {
  attachments: GalleryAttachment[];
  title?: string;
}) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  if (attachments.length === 0) return null;

  const lightboxImages: LightboxImage[] = [];
  const indexById = new Map<string, number>();

  for (const att of attachments) {
    if (att.url) {
      indexById.set(att.id, lightboxImages.length);
      lightboxImages.push({
        url: att.url,
        alt: att.caption ?? "Lampiran foto tiket",
        caption: att.caption,
      });
    }
  }

  return (
    <section className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
      <h2 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
        {title} ({attachments.length})
      </h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {attachments.map((attachment) => {
          const lbIndex = indexById.get(attachment.id);
          if (!attachment.url || lbIndex === undefined) {
            return (
              <p key={attachment.id} role="alert" className="text-sm text-red-700">
                Gagal memuat lampiran: {attachment.error ?? "URL file tidak tersedia."}
              </p>
            );
          }
          return (
            <button
              key={attachment.id}
              type="button"
              onClick={() => {
                setActiveIndex(lbIndex);
                setLightboxOpen(true);
              }}
              aria-label="Perbesar lampiran foto"
              className="group relative overflow-hidden rounded-lg border bg-[var(--surface-muted)] text-left focus-visible:outline-offset-2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={attachment.url}
                alt={attachment.caption ?? "Lampiran foto tiket"}
                className="h-44 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
              />
              <span className="absolute bottom-2 right-2 rounded-md border border-slate-700/40 bg-slate-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
                Perbesar
              </span>
            </button>
          );
        })}
      </div>

      <ImageLightbox
        images={lightboxImages}
        initialIndex={activeIndex}
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
      />
    </section>
  );
}
