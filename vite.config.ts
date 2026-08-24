/// <reference types="vitest" />
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import { configDefaults } from 'vitest/config'
import vuetify from 'vite-plugin-vuetify'
import { resolve } from 'node:path'
import topLevelAwait from 'vite-plugin-top-level-await'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const qBittorrentPort = env.VITE_QBITTORRENT_PORT ?? '8080'
  const proxyTarget = env.VITE_QBITTORRENT_TARGET ?? 'http://127.0.0.1'

  return {
    base: './',
    build: {
      target: 'esnext',
      outDir: mode === 'demo' ? './vuetorrent-demo' : './vuetorrent/public',
      rollupOptions: {
        output: {
          manualChunks: {
            // apexcharts: ['apexcharts', 'vue3-apexcharts'],
            vue: ['vue', 'vue-router', 'vue-i18n', 'vue3-toastify', 'vuedraggable', 'pinia', 'pinia-persistence-plugin'],
            vuetify: ['vuetify']
          }
        }
      }
    },
    define: {
      'import.meta.env.VITE_PACKAGE_VERSION': JSON.stringify(process.env.npm_package_version),
      'process.env': {}
    },
    plugins: [
      vue(),
      vuetify(),
      topLevelAwait({
        promiseExportName: '__tla',
        promiseImportName: i => `__tla_${i}`
      })
    ],
    publicDir: './public',
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      // tauri.conf.json's devUrl hardcodes 3000, so a silent fallback to
      // another port would leave the desktop shell pointing at nothing.
      strictPort: true,
      watch: {
        // Vite's watcher otherwise descends into the Rust build directory and
        // dies with EBUSY on target/debug/deps/*.dll the moment cargo has the
        // file open — which is always, during `tauri dev`. Nothing under
        // src-tauri/ is an input to the frontend build.
        ignored: ['**/src-tauri/**']
      },
      proxy: {
        '/api': {
          target: `${proxyTarget}:${qBittorrentPort}`,
          secure: false
        }
      }
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: [resolve(__dirname, 'tests/setup.ts')],
      // legacy/ant-ui holds the retired Nuxt frontend, kept only as reference
      // for the Phase 3 port (§5.1). Its tests import through Nuxt's `~/`
      // alias, which does not exist here, so vitest must not collect them.
      exclude: [...configDefaults.exclude, 'legacy/**'],
      coverage: {
        reportsDirectory: './tests/unit/coverage'
      },
      server: {
        deps: {
          inline: ['vuetify']
        }
      }
    }
  }
})
