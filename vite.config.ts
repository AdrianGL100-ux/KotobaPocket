import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Served from GitHub Pages at /KotobaPocket/. Override with KP_BASE=/ for local tests.
const base = process.env.KP_BASE ?? "/KotobaPocket/";

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "icon-192.png", "icon-512.png", "tokenizer-worker.js", "kuromoji/kuromoji.js"],
      manifest: {
        name: "KotobaPocket",
        short_name: "Kotoba",
        description: "Japonés en el móvil: escenas de anime, tarjetas y lectura.",
        lang: "es",
        start_url: base,
        scope: base,
        display: "standalone",
        orientation: "portrait",
        background_color: "#14161f",
        theme_color: "#14161f",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        globIgnores: ["**/kuromoji/**", "**/data/**", "**/audio/**"],
        navigateFallback: "index.html",
        runtimeCaching: [
          {
            // Big, rarely changing: tokenizer dictionary and word dictionary.
            urlPattern: ({ url }) => /\/kuromoji\/dict\/|\/data\/dict\.json$/.test(url.pathname),
            handler: "CacheFirst",
            options: { cacheName: "kp-dicts", cacheableResponse: { statuses: [0, 200] } },
          },
          {
            // Syllabus and stories: show the cached copy, refresh in the background.
            urlPattern: ({ url }) => /\/data\/(curriculum|stories|strokes)\.json$/.test(url.pathname),
            handler: "StaleWhileRevalidate",
            options: { cacheName: "kp-content", cacheableResponse: { statuses: [0, 200] } },
          },
          {
            urlPattern: ({ url }) => /\/audio\//.test(url.pathname),
            handler: "CacheFirst",
            options: { cacheName: "kp-audio", cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
