import { Buffer } from 'node:buffer'
import process from 'node:process'
import { once } from 'node:events'
import { Server } from 'node:http'
import { MIMEType } from 'node:util'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'
import { createLocalMailbox, submitMail } from '../worker/modules/mail-contract.ts'
import { inboxTitle, inboxUrl } from '../worker/lib/inbox-site.ts'
import { inboxPort, inboxToken } from './dev-inbox.mjs'

const { MAIL_INBOX_PORT = new URL(inboxUrl).port, MAIL_INBOX_TOKEN } = process.env

// Separate launches share the site's fixed port. Embedded callers can request an ephemeral loopback listener.
if (import.meta.main) {
  inboxPort(undefined, MAIL_INBOX_PORT)
  inboxToken(MAIL_INBOX_TOKEN)
}

const mailbox = createLocalMailbox()

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function renderMessage({ subject, from, to, replyTo, text, html }) {
  const addresses = JSON.stringify({ from, to, replyTo }, ['from', 'to', 'replyTo', 'name', 'email'], 2)
  const preview = html
    ? `<iframe sandbox title="Anteprima HTML" width="720" height="480" srcdoc="${escapeHtml(html)}"></iframe>`
    : ''

  return `<details><summary>${escapeHtml(subject)} · ${escapeHtml(to.map((recipient) => recipient.email).join(', '))}</summary>
  <pre>${escapeHtml(addresses)}</pre><pre>${escapeHtml(text ?? '')}</pre>${preview}</details>`
}

function showInbox(res) {
  res.setHeader('content-type', 'text/html; charset=utf-8')
  res.setHeader(
    'content-security-policy',
    "default-src 'none'; frame-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"
  )
  res.end(`<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(inboxTitle)} · Posta locale</title></head>
  <body><main><h1>Posta locale ${escapeHtml(inboxTitle)}</h1><p>Ultime 50 email in memoria. <a href="/">Aggiorna</a></p>
  ${mailbox.messages.toReversed().map(renderMessage).join('') || '<p>Nessun messaggio.</p>'}</main></body></html>`)
}

const MAX_BODY_BYTES = 1024 * 1024
const decompressors = new Map([
  ['gzip', createGunzip],
  ['deflate', createInflate],
  ['br', createBrotliDecompress],
])
const unsupportedBody = { status: 415, error: 'Formato della richiesta non supportato' }
const invalidBody = { status: 400, error: 'JSON non valido' }

function json(res, status, value) {
  const data = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(data),
  })
  res.end(data)
}

async function readJson(req) {
  const encoding = (req.headers['content-encoding'] || 'identity').toLowerCase()
  const decompress = decompressors.get(encoding)

  if (encoding !== 'identity' && !decompress) {
    return unsupportedBody
  }

  let decoder

  try {
    const type = new MIMEType(req.headers['content-type'])
    const charset = (type.params.get('charset') || 'utf-8').toLowerCase()

    if (type.essence !== 'application/json' || !charset.startsWith('utf-')) {
      return unsupportedBody
    }

    decoder = new TextDecoder(charset)
  } catch {
    return unsupportedBody
  }

  // Count decoded bytes even for chunked requests. Leave the socket open to return a 413.
  const input = decompress ? req.pipe(decompress({ signal: req.signal })) : req
  const chunks = []
  let size = 0

  try {
    for await (const chunk of input.iterator({ destroyOnReturn: false })) {
      size += chunk.length

      if (size > MAX_BODY_BYTES) {
        return { status: 413, error: 'Corpo della richiesta troppo grande' }
      }

      chunks.push(chunk)
    }

    const body = JSON.parse(decoder.decode(Buffer.concat(chunks, size)) || '{}')

    return body && typeof body === 'object' ? { body } : invalidBody
  } catch {
    return invalidBody
  } finally {
    if (input !== req) {
      input.destroy()
    }
  }
}

async function handleRequest(req, res) {
  res.setHeader('content-security-policy', "default-src 'none'")
  res.setHeader('x-content-type-options', 'nosniff')

  res.setHeader('cache-control', 'no-store')
  res.setHeader('referrer-policy', 'no-referrer')
  const host = `127.0.0.1:${req.socket.localPort}`
  const origin = req.headers.origin

  if (req.headers.host !== host || (req.method !== 'OPTIONS' && origin && origin !== `http://${host}`)) {
    return json(res, 403, { error: 'Accesso locale richiesto' })
  }

  if (req.url === '/' && req.method === 'GET') {
    return showInbox(res)
  }

  const path = req.url.split('?', 1)[0].replace(/\/$/u, '').toLowerCase()
  const health = path === '/healthz'
  const send = path === '/send-email'

  if (req.method === 'OPTIONS' && (health || send)) {
    const allow = health ? 'GET, HEAD' : 'POST'
    res.writeHead(200, { allow, 'content-type': 'text/plain' })

    return res.end(allow)
  }

  if (health && (req.method === 'GET' || req.method === 'HEAD')) {
    return json(res, 200, { ok: true })
  }

  if (!send || req.method !== 'POST') {
    return json(res, 404, { error: 'Percorso non trovato' })
  }

  if (MAIL_INBOX_TOKEN && req.headers['x-inbox-token'] !== MAIL_INBOX_TOKEN) {
    res.setHeader('connection', 'close')

    return json(res, 401, { error: 'Token relay non valido' })
  }

  const { body, status, error } = await readJson(req)

  if (error) {
    req.resume()

    return json(res, status, { error })
  }

  const { to, subject, text, html, from, replyTo } = body

  if (!Array.isArray(to) || !to.length || !to.every((recipient) => typeof recipient?.email === 'string')) {
    return json(res, 400, { error: 'Destinatario mancante' })
  }

  const validContent = [subject, text, html].every((value) => value === undefined || typeof value === 'string')

  if (!validContent || !subject || (!text && !html)) {
    return json(res, 400, { error: 'Oggetto e contenuto obbligatori' })
  }

  const result = await submitMail({ from, to, subject, text, html, replyTo }, mailbox)

  if (mailbox.messages.length > 50) {
    mailbox.messages.shift()
  }

  json(res, 200, result)
}

/** The dev launcher owns the lifetime of this loopback listener. */
export const server = new Server(handleRequest)
server.listen(Number(MAIL_INBOX_PORT), '127.0.0.1', () => {
  console.log(`Posta locale ${escapeHtml(inboxTitle)} http://127.0.0.1:${server.address().port}/`)
})
await once(server, 'listening')
