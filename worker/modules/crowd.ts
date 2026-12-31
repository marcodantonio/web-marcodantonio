import { DurableObject } from 'cloudflare:workers'
import { MOST, type News, PACE, readStep, type Step } from '@/features/explore/lib/steps'
import { limitFailure } from '../lib/rate-limit-http'
import { consumeRateLimit, getClientFingerprint } from '../lib/memory-rate-limit'
import { matchesOrigin } from '../lib/csrf-origin'

/** What the server knows about one visitor. It is only in the memory of the connection, and goes away with it. */
type Visitor = { id: string; step: Step | null; seen: number }

const visitorOf = (socket: WebSocket) => socket.deserializeAttachment() as Visitor

/** The visitors who are on the map now. It passes each step to the others and saves nothing. */
export class Crowd extends DurableObject {
  override async fetch() {
    const now = Date.now()
    const here = this.ctx.getWebSockets().filter((socket) => {
      const fresh = now - visitorOf(socket).seen < PACE.gone

      if (!fresh) {
        this.leave(socket)
      }

      return fresh
    })

    if (here.length >= MOST) {
      return new Response(null, { status: 503 })
    }

    const { 0: page, 1: socket } = new WebSocketPair()

    this.ctx.acceptWebSocket(socket)
    socket.serializeAttachment({ id: crypto.randomUUID().slice(0, 8), step: null, seen: now } satisfies Visitor)

    for (const { id, step } of here.map(visitorOf)) {
      if (step) {
        socket.send(JSON.stringify([id, step] satisfies News))
      }
    }

    return new Response(null, { status: 101, webSocket: page })
  }

  override webSocketMessage(socket: WebSocket, text: string | ArrayBuffer) {
    const step = readStep(text)
    const { id, step: last, seen } = visitorOf(socket)
    const now = Date.now()

    // Half of the pace is enough for a slow network that sends two steps at once. The first step comes right after the connection.
    if (!step || (last && now - seen < PACE.step / 2)) {
      return
    }

    socket.serializeAttachment({ id, step, seen: now } satisfies Visitor)
    this.tell(socket, [id, step])
  }

  override webSocketClose(socket: WebSocket) {
    this.leave(socket)
  }

  override webSocketError(socket: WebSocket) {
    this.leave(socket)
  }

  private leave(socket: WebSocket) {
    this.tell(socket, [visitorOf(socket).id, null])
    socket.close()
  }

  private tell(from: WebSocket, news: News) {
    const text = JSON.stringify(news)

    for (const socket of this.ctx.getWebSockets()) {
      if (socket !== from && socket.readyState === WebSocket.OPEN) {
        socket.send(text)
      }
    }
  }
}

/** Opens the live connection of the map. */
export function joinCrowd(request: Request, env: Env): Response | Promise<Response> {
  const { headers } = request
  const refuse = (status: number) => new Response(null, { status })

  if (headers.get('upgrade') !== 'websocket') {
    return refuse(426)
  }

  if (!matchesOrigin(request, new URL(request.url))) {
    return refuse(403)
  }

  const { allowed, retryAfterSeconds } = consumeRateLimit(`crowd:${getClientFingerprint(headers)}`, {
    limit: 20,
    windowMs: 60 * 1000,
  })

  if (!allowed) {
    return limitFailure(retryAfterSeconds)
  }

  return env.CROWD.getByName('map').fetch(request)
}
