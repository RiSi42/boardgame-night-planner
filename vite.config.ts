import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/boardgame-night-planner/",
  plugins: [react()],
});
