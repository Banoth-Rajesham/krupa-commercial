import crypto from 'node:crypto'
import fs from 'node:fs'

// Tells the browser which code may run on the website. Anything else, such as code hidden in a customer name or in a
// PDF, is refused. The tag generator runs inside this page, so its own code is allowed by its fingerprint, which is
// made again at every build.
export function contentPolicy() {
  return {
    name: 'content-policy',
    apply: 'build',
    transformIndexHtml() {
      const tool = fs.readFileSync(new URL('./public/defective-tags/app.js', import.meta.url), 'utf8').replace(/\r\n?/g, '\n')
      const fingerprint = crypto.createHash('sha256').update(tool).digest('base64')
      const content = [
        "default-src 'self'",
        `script-src 'self' 'wasm-unsafe-eval' 'sha256-${fingerprint}' https://cdn.sheetjs.com/xlsx-0.20.1/ https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/`,
        "worker-src 'self' blob:",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob:",
        "connect-src 'self' data: blob:",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
      ].join('; ')
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content }, injectTo: 'head-prepend' }]
    },
  }
}
