import { defineConfig, runnerImport, type Plugin } from "vite";
import { createElement, type ComponentType } from 'react'
import { renderToString } from 'react-dom/server'

// Publish a separate, readable document only for the public root.
function landingDocument(): Plugin {
  return {
    name: 'academixy-landing-document',
    enforce: 'post',
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url === '/') req.url = '/landing.html'
        next()
      })
    },
    async generateBundle(_, bundle) {
      const entry = bundle['index.html']
      if (!entry || entry.type !== 'asset') this.error('Missing Academixy entry')
      const { module } = await runnerImport<{ default: ComponentType }>(
        path.resolve(import.meta.dirname, 'src/campus/public/Landing.tsx'), {configFile:false}
      )
      const page = renderToString(createElement(module.default))
      const title = 'Academixy: school management system for South African schools'
      const description = 'One online campus where students learn, teachers teach, parents follow and the office runs the day.'
      const source = String(entry.source)
        .replace('</title>', '</title><link rel="preload" as="font" type="font/woff2" crossorigin href="/excellence/inter-latin-700-normal.woff2"><link rel="preload" as="font" type="font/woff2" crossorigin href="/excellence/inter-latin-400-normal.woff2">')
        .replaceAll('Academixy - One online campus',title)
        .replace('One online campus for students, teachers, parents and the school office.',description)
        .replace('Explore a school day on Academixy.',description)
        .replace('<div id="root"></div>', () => '<div id="root">'+page+'</div>')
      if (!source.includes('ax-home')) this.error('Missing landing content')
      this.emitFile({type:'asset',fileName:'landing.html',source})
    }
  }
}

import react from "@vitejs/plugin-react-swc";
import path from "path";

type MiddlewareServer = { middlewares: { use: (handler: (request: { url?: string }, response: { statusCode: number; end: () => void }, next: () => void) => void) => void } };
const blockPrivatePaths = () => {
  const install = (server: MiddlewareServer) => {
    server.middlewares.use((request, response, next) => {
      const pathname = new URL(request.url || '/', 'http://127.0.0.1').pathname;
      if (/^\/(?:storage|config)(?:\/|$)/.test(pathname) || /^\/\.env(?:\.|$)/.test(pathname)) {
        response.statusCode = 404;
        response.end();
        return;
      }
      next();
    });
  };
  return {
    name: "academixy-private-paths",
    configureServer: install,
    configurePreviewServer: install,
  };
};

// https://vitejs.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  server: {
    host: "127.0.0.1",
    port: 8090,
    strictPort: true,
    fs: {
      allow: [path.resolve(import.meta.dirname)],
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/api/**',
        `${path.resolve(import.meta.dirname, 'storage').replace(/\\/g, '/')}/**`,
        '**/config/ftp*',
      ],
    },
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8081',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: "127.0.0.1",
    port: 8090,
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8081',
        changeOrigin: true,
      },
    },
  },
  plugins: [react(), blockPrivatePaths(), landingDocument()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](?:react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'vendor-ui', test: /node_modules[\\/]lucide-react[\\/]/ },
          ],
        },
      },
    }
  },
});
