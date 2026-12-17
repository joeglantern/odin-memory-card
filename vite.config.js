import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The built page may only talk to the Pokémon API and load its pictures.
// It is added only to the build, because the dev server needs inline scripts.
const CSP =
  "default-src 'self'; connect-src https://pokeapi.co https://cloudflareinsights.com; " +
  "img-src https://raw.githubusercontent.com; script-src 'self' https://static.cloudflareinsights.com; " +
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; " +
  "form-action 'none'; base-uri 'none'"

const securityPolicy = {
  name: 'security-policy',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
}

export default defineConfig({
  // Served from GitHub Pages under the repo's name.
  base: '/odin-memory-card/',
  plugins: [react(), securityPolicy],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/setupTests.js'],
  },
})
