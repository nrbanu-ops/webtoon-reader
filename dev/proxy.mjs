// Geliştirme proxy'si (yalnızca tarayıcıda test için). APK'da kullanılmaz:
// orada istekler CapacitorHttp ile native katmandan çıkar.
import http from 'node:http';
const PORT = process.env.PORT || 8899;
http.createServer(async (req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  try {
    const u = new URL(req.url, 'http://x');
    const target = u.searchParams.get('u');
    const method = u.searchParams.get('m') || 'GET';
    const headers = JSON.parse(Buffer.from(u.searchParams.get('h') || 'e30=', 'base64').toString('utf8'));
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = method === 'GET' ? undefined : Buffer.concat(chunks);
    const r = await fetch(target, { method, headers, body, redirect: 'follow' });
    const buf = Buffer.from(await r.arrayBuffer());
    res.writeHead(r.status, { ...cors, 'Content-Type': r.headers.get('content-type') || 'application/octet-stream' });
    res.end(buf);
  } catch (e) { res.writeHead(502, cors); res.end(String(e)); }
}).listen(PORT, () => console.log('proxy :' + PORT));
