import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  plugins: [
    viteSingleFile(),
    {
      name: 'bundled-licenses',
      apply: 'build',
      transformIndexHtml(html) {
        const licenses = ['three', '@fontsource/ma-shan-zheng'].map((pkg) =>
          readFileSync('node_modules/' + pkg + '/LICENSE', 'utf8'),
        )
        return html.replace(
          '</body>',
          () =>
            '<template id="licenses">' +
            licenses.join('\n\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
            '</template>\n</body>',
        )
      },
    },
  ],
})
