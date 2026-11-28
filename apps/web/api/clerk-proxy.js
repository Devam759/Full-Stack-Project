export default async function handler(req, res) {
  const url = new URL(req.url, `https://${req.headers.host}`);
  const rawPath = url.searchParams.get('path') || '';
  url.searchParams.delete('path');

  const query = url.searchParams.toString();
  const targetUrl = `https://frontend-api.clerk.dev/${rawPath}${query ? `?${query}` : ''}`;

  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const headers = new Headers();

  for (const [key, value] of Object.entries(req.headers)) {
    if (
      value &&
      !['host', 'connection', 'content-length', 'transfer-encoding'].includes(key.toLowerCase())
    ) {
      headers.set(key, Array.isArray(value) ? value.join(', ') : value);
    }
  }

  headers.set('Clerk-Proxy-Url', `https://${host}/__clerk`);
  if (process.env.CLERK_SECRET_KEY) {
    headers.set('Clerk-Secret-Key', process.env.CLERK_SECRET_KEY);
  }

  const hasBody = !['GET', 'HEAD'].includes(req.method || 'GET');
  let body;
  if (hasBody) {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks);
  }

  const upstream = await fetch(targetUrl, {
    method: req.method,
    headers,
    body,
    redirect: 'manual',
  });

  res.statusCode = upstream.status;
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (
      !['content-encoding', 'content-length', 'transfer-encoding', 'set-cookie'].includes(lower)
    ) {
      res.setHeader(key, value);
    }
  });
  const setCookies = upstream.headers.getSetCookie?.() || [];
  if (setCookies.length > 0) {
    res.setHeader('set-cookie', setCookies);
  }

  const buf = Buffer.from(await upstream.arrayBuffer());
  res.end(buf);
}
