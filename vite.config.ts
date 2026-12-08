import path from 'node:path'
import { structuraAi } from '@structura/ai/server'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defaultClientConditions, defineConfig, loadEnv, type Plugin } from 'vite'
import { structuraWord } from './backend/src/word.ts'

/**
 * The API under the app's base: run at another base (RetainNote serves it at /retainnote-apps/structura/), the pages ask
 * `<base>api/…`, answered as `/api/…` by the plugins and the backend's proxy below. First of the plugins, so it is
 * before their middlewares.
 */
function apiUnderBase(): Plugin {
  return {
    name: 'structura-api-under-base',
    configureServer(server) {
      const base = server.config.base
      if (base === '/') return
      server.middlewares.use((request, _response, next) => {
        if (request.url?.startsWith(`${base}api/`)) request.url = request.url.slice(base.length - 1)
        next()
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  // "AI 填写" runs on this server, with its settings and keys from .env.local or the environment
  // (AI_PROVIDER, ANTHROPIC_*, OPENAI_*); the browser never sees them. So does 导出 Word with
  // editable ChemDraw objects, through chem2office on this machine (CHEM2OFFICE_DIR, CHEM2OFFICE_PYTHON).
  plugins: [
    apiUnderBase(),
    react(),
    tailwindcss(),
    structuraAi(loadEnv(mode, import.meta.dirname, ['AI_', 'ANTHROPIC_', 'OPENAI_'])),
    structuraWord({ ...process.env, ...loadEnv(mode, import.meta.dirname, ['CHEM2OFFICE_']) }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      // The 通式 page, from chem-structura's sources: the app's own page, not in the published package.
      '@structura/markush-page': path.resolve(import.meta.dirname, './packages/react/src/markushPage.ts'),
    },
    // The workspace packages (@structura/*) are used from their TypeScript sources, not a built dist/.
    conditions: ['structura-source', ...defaultClientConditions],
  },
  // Three pages: drawing (index.html), 通式 (markush.html), and a structure in an article of RetainNote (block.html).
  build: {
    rollupOptions: { input: { main: path.resolve(import.meta.dirname, 'index.html'), markush: path.resolve(import.meta.dirname, 'markush.html'), block: path.resolve(import.meta.dirname, 'block.html') } },
  },
  // Agent worktrees live under .claude/; their edits must not reload this app's pages.
  server: {
    watch: { ignored: ['**/.claude/**'] },
    // The user's templates are kept by the backend (npm run backend); the app calls same-origin paths.
    proxy: Object.fromEntries(['/api/templates', '/api/health'].map((route) => [route, `http://127.0.0.1:${process.env.STRUCTURA_BACKEND_PORT ?? 25174}`])),
  },
}))
