import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import path from 'path'

export default defineConfig({
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    outDir: 'dist-landing',
    emptyOutDir: true,
    minify: true,
    cssCodeSplit: false,
    lib: {
      entry: path.resolve(import.meta.dirname, 'src/campus/public/deploy-entry.tsx'),
      formats: ['es'],
      fileName: () => 'landing-ui-20261231.js',
      cssFileName: 'landing-ui-20261231',
    },
    rolldownOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
})
