import type { MetadataRoute } from "next";

/** Makes the platform installable as an app (phone home screen, desktop, later Google Play). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/portal",
    name: "Spetion Private School",
    short_name: "Spetion",
    description: "Spetion Private School — elektron kundalik, dars jadvali, uy vazifalari va maktab portali.",
    start_url: "/portal?app=1",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#050505",
    theme_color: "#050505",
    lang: "uz",
    categories: ["education"],
    // lets Chrome report "already installed" to the website (navigator.getInstalledRelatedApps)
    related_applications: [{ platform: "webapp", url: "https://spetion-school.vercel.app/manifest.webmanifest" }],
    prefer_related_applications: false,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
