import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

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
export default defineConfig(({ mode }) => ({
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
  plugins: [react(), blockPrivatePaths(), mode === "development" && componentTagger()].filter(Boolean),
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
}));
