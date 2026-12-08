// Vitest reuses vite.config.js, so specs compile .vue files and auto-import PrimeVue components like the app.
import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.js";

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      include: ["src/**/*.spec.js"],
    },
  }),
);
