// Local preview only. Stands in for Supabase's REST endpoint and the media domain:
//   GET /rest/v1/<table or view>   rows read as the "anon" role, so row level security applies
//   GET /media/<key>               files from the media folder, with range requests for video
//   anything else                  the exported web app (single-page fallback)
//
//   tsx dev/server.ts <postgres url> <work folder> <web export folder> [port]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import pg from 'pg';

const [url, root, webDir, port = '8787'] = process.argv.slice(2);
if (!url || !root || !webDir) throw new Error('usage: tsx dev/server.ts <postgres url> <work folder> <web export folder> [port]');
const pool = new pg.Pool({ connectionString: url });

const TYPES: Record<string, string> = {
  '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.html': 'text/html',
  '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.map': 'application/json',
};

createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url ?? '/', 'http://localhost');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') return void res.writeHead(204).end();

  if (pathname.startsWith('/rest/v1/')) {
    const table = pathname.slice('/rest/v1/'.length);
    if (!/^[a-z_]+$/.test(table)) return void res.writeHead(400).end();
    const order = (searchParams.get('order') ?? '')
      .split(',')
      .filter((part) => /^[a-z_]+\.(asc|desc)$/.test(part))
      .map((part) => part.replace('.', ' '))
      .join(', ');
    const client = await pool.connect();
    try {
      await client.query('begin; set local role anon');
      const result = await client.query(`select * from public.${table} ${order ? `order by ${order}` : ''}`);
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result.rows));
    } catch (error) {
      res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ message: (error as Error).message }));
    } finally {
      await client.query('rollback');
      client.release();
    }
    return;
  }

  const isMedia = pathname.startsWith('/media/');
  const base = isMedia ? join(root, 'media') : webDir;
  let file = join(base, normalize(isMedia ? pathname.slice('/media'.length) : pathname));
  if (!file.startsWith(base)) return void res.writeHead(403).end();
  if (!existsSync(file) || statSync(file).isDirectory()) {
    if (isMedia) return void res.writeHead(404).end();
    file = join(webDir, 'index.html');
  }
  const size = statSync(file).size;
  const headers: Record<string, string | number> = {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Accept-Ranges': 'bytes',
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...headers, 'Content-Length': size });
    createReadStream(file).pipe(res);
  }
}).listen(Number(port), () => console.log(`local preview on http://localhost:${port}`));
