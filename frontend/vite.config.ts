import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/auth": "http://localhost:8000",
      "/groups": "http://localhost:8000",
      "/scan": "http://localhost:8000",
      "/videos": "http://localhost:8000",
      "/search": "http://localhost:8000",
      "/stream": "http://localhost:8000",
      "/thumbnail": "http://localhost:8000",
      "/bookmarks": "http://localhost:8000",
      "/app": "http://localhost:8000",
    },
  },
});
