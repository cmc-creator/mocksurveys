import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Keep mapped-drive paths intact when this workspace is on a UNC share.
    preserveSymlinks: true,
  },
});
