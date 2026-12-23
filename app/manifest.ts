import type { MetadataRoute } from "next";
import { siteProfile } from "@/content/site";
import { PALETTES } from "@/lib/stage/palette";

export default function manifest(): MetadataRoute.Manifest {
  const { ground } = PALETTES.light.home;

  return {
    name: siteProfile.name,
    short_name: "MD",
    description: siteProfile.focus,
    start_url: "/",
    display: "browser",
    background_color: ground,
    theme_color: ground,
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
