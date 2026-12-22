import { build } from 'vite'
import { readFile, writeFile, mkdir } from 'node:fs/promises'

// Build an independent file:// version of the app. Vite inlines the mesh,
// textures, icons and font. The regular web build keeps cacheable assets.
const result = await build({
  configFile: false,
  build: {
    write: false,
    assetsInlineLimit: () => true,
    rollupOptions: { output: { inlineDynamicImports: true } },
    modulePreload: false,
  },
})
const output = result.output
const script = output.find((entry) => entry.type === 'chunk' && entry.isEntry)
const css = output.find((entry) => entry.fileName.endsWith('.css'))
const html = output.find((entry) => entry.fileName === 'index.html')
const logo = await readFile('public/flux.svg', 'base64')
const notices = await readFile('public/NOTICE.txt', 'utf8')
const page = html.source
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () => '<script type="module">' + script.code.replaceAll('</script>', '<\\/script>') + '</script>',
  )
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css.source + '</style>')
  .replaceAll('/flux.svg', 'data:image/svg+xml;base64,' + logo)
  .replace('</body>', () => '<script type="text/plain" id="licenses">' + notices + '</script></body>')
await mkdir('dist', { recursive: true })
await writeFile('dist/FluxLab.html', page)
console.log('Standalone simulation written to dist/FluxLab.html')
