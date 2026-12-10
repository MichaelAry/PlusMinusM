import { defineConfig, searchForWorkspaceRoot } from "vite";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    fs: { allow: [searchForWorkspaceRoot(fileURLToPath(new URL(".", import.meta.url))), fileURLToPath(new URL("../../tests/studio", import.meta.url))] },
    strictPort: true,
    host: "127.0.0.1",
    port: 1420,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: { target: "es2022" },
});
