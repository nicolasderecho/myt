/**
 * Accept, then close: a browser can read a close code, but not why a connection was refused.
 * Not ctx.acceptWebSocket, so it never counts as one of a room's sockets.
 */
export function refuse(code: number, reason: string): Response {
  const [client, server] = Object.values(new WebSocketPair())
  server.accept()
  server.close(code, reason)
  return new Response(null, { status: 101, webSocket: client })
}
