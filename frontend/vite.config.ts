import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

function socialMetaPlugin(siteUrl: string): Plugin {
  const normalizedUrl = siteUrl.trim().replace(/\/+$/, '')

  return {
    name: 'veritranscript-social-meta',
    transformIndexHtml(html) {
      const ogImageUrl = normalizedUrl ? `${normalizedUrl}/og-image.png` : '/og-image.png'
      const canonicalBlock = normalizedUrl
        ? `<link rel="canonical" href="${normalizedUrl}/" />\n    <meta property="og:url" content="${normalizedUrl}/" />`
        : ''

      return html
        .replace(/__OG_IMAGE_URL__/g, ogImageUrl)
        .replace(/\s*<!-- __CANONICAL_AND_OG_URL__ -->/, canonicalBlock ? `\n    ${canonicalBlock}` : '')
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react(), socialMetaPlugin(env.VITE_SITE_URL ?? '')],
  }
})
