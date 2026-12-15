import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "IT Service Desk | Debito Jogja",
    short_name: "IT Service Desk",
    description:
      "Portal layanan IT, pelacakan SLA, inventaris aset, dan stok sparepart Debito Jogja.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#1d4ed8",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
