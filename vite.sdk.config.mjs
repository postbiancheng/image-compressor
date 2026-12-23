import { defineConfig } from 'vite'

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist-sdk',
    emptyOutDir: true,
    lib: {
      entry: 'src/sdk/pack-entry.mjs',
      formats: ['es'],
      fileName: () => 'halo-compress.mjs',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
})
