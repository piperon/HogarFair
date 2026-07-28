// ============================================================================
// Sincronización en tiempo real por WebSocket.
// Los clientes se conectan a /ws?token=JWT y se agrupan por household_id.
// El backend emite eventos ({type, payload}) a todos los miembros del hogar.
// ============================================================================

/** Map<household_id, Set<WebSocket>> */
const rooms = new Map();

export function registerWebsocket(fastify) {
  fastify.get('/ws', { websocket: true }, (socket, req) => {
    // Autenticación por token en query string
    const token = req.query?.token;
    let payload;
    try {
      payload = fastify.jwt.verify(token);
    } catch {
      socket.close(4001, 'token inválido');
      return;
    }

    const houseId = payload.household_id;
    if (!houseId) {
      socket.close(4002, 'sin hogar');
      return;
    }

    if (!rooms.has(houseId)) rooms.set(houseId, new Set());
    rooms.get(houseId).add(socket);

    socket.send(JSON.stringify({ type: 'connected', payload: { household_id: houseId } }));

    // Ping/keepalive básico
    socket.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ping') socket.send(JSON.stringify({ type: 'pong' }));
      } catch {
        /* ignora mensajes malformados */
      }
    });

    socket.on('close', () => {
      const set = rooms.get(houseId);
      if (set) {
        set.delete(socket);
        if (set.size === 0) rooms.delete(houseId);
      }
    });
  });
}

/**
 * Emite un evento a todos los clientes conectados de un hogar.
 * @param {number} householdId
 * @param {string} type
 * @param {any} payload
 */
export function broadcast(householdId, type, payload) {
  const set = rooms.get(householdId);
  if (!set) return;
  const msg = JSON.stringify({ type, payload });
  for (const socket of set) {
    // 1 === WebSocket.OPEN
    if (socket.readyState === 1) socket.send(msg);
  }
}
