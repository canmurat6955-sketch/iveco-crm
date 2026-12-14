import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

// /adr linkinin WhatsApp önizlemesi: aynı sayfa, tankerli S-Way görseli ve ADR başlığıyla.
const adrPreviewPage = () => ({
  name: 'adr-preview-page',
  apply: 'build',
  closeBundle() {
    const dist = path.resolve(__dirname, 'dist')
    const title = 'ADR uyumlu IVECO araçlar – KDV ve ÖTV tablosu'
    const desc = 'Eurocargo 150E21, 160E32 ve S-Way çekici: fiyat, KDV ve ÖTV ayrı ayrı. IVECO ERC Samsun, Can Murat, 0544 622 59 31'
    const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
      .replaceAll('/og-erc-samsun.jpg', '/vehicles/adr-onizleme.jpg')
      .replace(/(<meta property="og:url" content="[^"]*)\/fiyat-listesi"/, '$1/adr"')
      .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*/g, `$1${title}`)
      .replace(/(<meta (?:property="og:description"|name="twitter:description"|name="description") content=")[^"]*/g, `$1${desc}`)
      .replace(/(<meta property="og:image:alt" content=")[^"]*/, '$1Akaryakıt tankeri çeken IVECO S-Way')
    fs.mkdirSync(path.join(dist, 'adr'), { recursive: true })
    fs.writeFileSync(path.join(dist, 'adr', 'index.html'), html)
  },
})

export default defineConfig({
  plugins: [react(), adrPreviewPage()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    hmr: {
      clientPort: 443,
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
