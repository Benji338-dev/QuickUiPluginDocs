const PRESENCE_MS = 90_000;
const MAX_EVENT_BYTES = 512;
const identifier = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const parisDate = new Intl.DateTimeFormat('fr-CA', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
});

function dayInParis(timestamp) {
    const parts = parisDate.formatToParts(timestamp);
    const part = (type) => parts.find((value) => value.type === type).value;
    return `${part('year')}-${part('month')}-${part('day')}`;
}

function json(body, status = 200) {
    return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readEvent(request) {
    if (!request.headers.get('Content-Type')?.startsWith('application/json') || !request.body) return;
    const reader = request.body.getReader();
    const text = new TextDecoder();
    let bytes = 0;
    let body = '';
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_EVENT_BYTES) {
            await reader.cancel();
            return;
        }
        body += text.decode(value, { stream: true });
    }
    try { return JSON.parse(body + text.decode()); } catch { return undefined; }
}

async function ingest(request, env, now) {
    if (env.EVENT_LIMIT) {
        const key = request.headers.get('CF-Connecting-IP') || 'unknown';
        const { success } = await env.EVENT_LIMIT.limit({ key });
        if (!success) return json({ error: 'rate_limited' }, 429);
    }

    const event = await readEvent(request);
    if (!event || !['open', 'heartbeat', 'close'].includes(event.type) ||
        typeof event.session !== 'string' || !identifier.test(event.session) ||
        typeof event.installation !== 'string' || !identifier.test(event.installation) ||
        !Number.isSafeInteger(event.sequence) || event.sequence < 1 ||
        (event.type === 'open' && event.sequence !== 1)) {
        return json({ error: 'invalid_event' }, 400);
    }

    await env.DB.prepare(`
        INSERT INTO sessions (id, installation, day, last_seen, sequence, closed)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            last_seen = MAX(sessions.last_seen, excluded.last_seen),
            sequence = excluded.sequence,
            closed = excluded.closed
        WHERE sessions.installation = excluded.installation
            AND sessions.closed = 0 AND sessions.sequence < excluded.sequence
    `).bind(event.session.toLowerCase(), event.installation.toLowerCase(), dayInParis(now),
        now, event.sequence, event.type === 'close' ? 1 : 0).run();
    return new Response(null, { status: 204 });
}

export async function route(request, env, now = Date.now()) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/events') {
        if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
        return ingest(request, env, now);
    }
    if (pathname === '/api/stats') {
        if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
        const day = dayInParis(now);
        const monthStart = `${day.slice(0, 7)}-01`;
        const counts = await env.DB.prepare(`
            SELECT
                (SELECT COUNT(DISTINCT installation) FROM sessions WHERE closed = 0 AND last_seen > ?) AS active,
                (SELECT COUNT(*) FROM sessions WHERE day = ?) AS today,
                (SELECT COUNT(*) FROM sessions WHERE day BETWEEN ? AND ?) AS month
        `).bind(now - PRESENCE_MS, day, monthStart, day).first();
        return json({ ...counts, updatedAt: new Date(now).toISOString() });
    }
    if (pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
    return env.ASSETS.fetch(request);
}

export default {
    async fetch(request, env) {
        try { return await route(request, env); }
        catch { return json({ error: 'temporarily_unavailable' }, 503); }
    },
    async scheduled(_event, env) {
        const cutoff = Date.now() - 45 * 86_400_000;
        await env.DB.prepare('DELETE FROM sessions WHERE last_seen < ?').bind(cutoff).run();
    },
};
