import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type ProxyOptions } from "vite";
import { VitePWA } from "vite-plugin-pwa";

function devProxy(): Record<string, ProxyOptions> {
  return {
    "/webmail-api": {
      target: process.env.POSTERN_DEV_API ?? "http://127.0.0.1:18080",
      rewrite: (url) => url.replace(/^\/webmail-api/, ""),
      ws: true,
      configure: (proxy) => {
        proxy.on("proxyRes", (proxyRes, _req, res) => {
          if (!/^text\/event-stream/i.test(proxyRes.headers["content-type"] ?? "")) return;
          setImmediate(() => res.flushHeaders());
        });
      },
    },
  };
}

const BASE = "/";

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), "dist");

interface ShellEntry {
  url: string;
  revision: string | null;
  size: number;
  integrity?: string;
}

async function withIntegrity(entries: ShellEntry[]): Promise<{ manifest: ShellEntry[]; warnings: string[] }> {
  const manifest = await Promise.all(
    entries.map(async (entry) => {
      const body = await readFile(resolve(DIST, entry.url));
      return { ...entry, integrity: `sha256-${createHash("sha256").update(body).digest("base64")}` };
    }),
  );
  return { manifest, warnings: [] };
}

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src/sw",
      filename: "sw.ts",
      registerType: "prompt",
      injectRegister: false,
      includeManifestIcons: false,
      manifest: {
        id: BASE,
        name: "Postern",
        short_name: "Postern",
        description: "Postern, a webmail client for Stalwart.",
        lang: "en",
        dir: "ltr",
        display: "standalone",
        scope: BASE,
        start_url: BASE,
        theme_color: "#e8ebe7",
        background_color: "#e8ebe7",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "pwa-maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,png,svg,webmanifest,woff2}"],
        manifestTransforms: [withIntegrity],
      },
    }),
  ],
  build: { outDir: "dist" },
  server: { port: 5173, proxy: devProxy() },
  preview: { proxy: devProxy() },
});
