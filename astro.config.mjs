// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import react from "@astrojs/react";

import sitemap from "@astrojs/sitemap";
import { rm } from "node:fs/promises";

// os playgrounds de /dev (páginas e public/dev) só existem em desenvolvimento: saem do site publicado (04/12/2026)
const semDev = { name: "sem-dev", hooks: { "astro:build:done": async ({ dir }) => {
  await rm(new URL("dev/", dir), { recursive: true, force: true });
  await rm(new URL("dev.html", dir), { force: true });
} } };

export default defineConfig({
  site: "https://usemusa.app",
  output: "static",
  // React só para as ilhas que usam Base UI (controles do mapa, ADR 0006)
  // sitemap: só as páginas públicas (sem os playgrounds de /dev e as folhas de /imprimir)
  integrations: [react(), semDev, sitemap({ filter: (url) => !/\/(dev|imprimir|404)(\/|\.|$)/.test(new URL(url).pathname) })],
  build: { format: "file" },
  server: { port: 4321, host: "127.0.0.1" },
  vite: {
    plugins: [tailwindcss()],
    // os painéis de revisão (só em dev) importam dialkit e agentation direto de node_modules
    server: { fs: { allow: ["."] } }
  }
});