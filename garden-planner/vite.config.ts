import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  plugins: [react()],
  // Production builds (and `vite preview` of them) are served by GitHub Pages at
  // /garden-planner/; the dev server stays at the site root. Pages use # addresses, so no
  // server-side routing is needed.
  base: command === 'build' || isPreview ? '/garden-planner/' : '/',
  build: {
    // The ZIP code list (src/data/zcta-centroids.txt, about 700 kB) is its own chunk, loaded
    // only on the first ZIP lookup, so its size doesn't slow the page load. The limit is
    // raised just above it to keep the build quiet; the main bundle is far below it.
    chunkSizeWarningLimit: 800,
  },
  test: {
    // The component tests that run axe on a whole page take a few seconds each, and
    // GitHub's runners can be slower than this computer, so the 5s default timed out there.
    testTimeout: 20_000,
    // e2e/ holds the Playwright browser checks (npm run e2e), not Vitest tests.
    exclude: [...configDefaults.exclude, 'e2e/**'],
    // CSS is stubbed out in tests by default; index.css is read for real, so
    // src/reducedMotion.test.ts can check its reduced-motion rules.
    css: { include: [/src\/index\.css/] },
  },
}))
