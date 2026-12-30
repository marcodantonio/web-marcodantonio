import process from 'node:process'
import { developmentPort } from './ci/web-options.mjs'
import { inboxPort, inboxToken } from './dev-inbox.mjs'
import { defaultPort } from './dev-site.mjs'

inboxPort(developmentPort() ?? defaultPort)
inboxToken(process.env.MAIL_INBOX_TOKEN)
process.env.DEV_INBOX_LAUNCH = '1'
await import('./dev.mjs')
