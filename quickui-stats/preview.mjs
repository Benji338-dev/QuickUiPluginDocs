import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import worker from './worker.mjs';

const database = new DatabaseSync(':memory:');
database.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));

const assets = new Map([
    ['/', ['index.html', 'text/html']],
    ['/dashboard.js', ['dashboard.js', 'text/javascript']],
    ['/styles.css', ['styles.css', 'text/css']],
]);

const env = {
    DB: {
        prepare(sql) {
            const statement = database.prepare(sql);
            return { bind: (...args) => ({
                run: () => statement.run(...args),
                first: () => statement.get(...args),
            }) };
        },
    },
    ASSETS: {
        async fetch(request) {
            const file = assets.get(new URL(request.url).pathname);
            if (!file) return new Response('Introuvable', { status: 404 });
            const [name, contentType] = file;
            const body = await readFile(new URL(`./public/${name}`, import.meta.url));
            return new Response(body, { headers: { 'Content-Type': `${contentType}; charset=utf-8` } });
        },
    },
};

const port = Number(process.env.QUICKUI_PREVIEW_PORT || 8787);
const origin = `http://127.0.0.1:${port}`;

createServer(async (incoming, outgoing) => {
    const body = incoming.method === 'POST' ? Readable.toWeb(incoming) : undefined;
    const request = new Request(`${origin}${incoming.url}`, {
        method: incoming.method, headers: incoming.headers, body, duplex: 'half',
    });
    const response = await worker.fetch(request, env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, '127.0.0.1', () => process.stdout.write(`${origin}\n`));
