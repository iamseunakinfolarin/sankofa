/**
 * Answers the app's read requests from plain files, for the static web demo.
 *
 * The demo site has one JSON file per view at /rest/v1/<view>, holding every row.
 * This reads that file and applies the request's "eq" filters, order and limit,
 * which a real content server would have done itself. Read-only, and only the
 * few query features the engine uses.
 */
export const staticBackendFetch: typeof fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  const response = await fetch(`${url.origin}${url.pathname}`, { method: 'GET', signal: init?.signal ?? null });
  if (!response.ok) return response;
  let rows = (await response.json()) as Record<string, unknown>[];

  for (const [column, value] of url.searchParams) {
    if (column === 'select' || column === 'order' || column === 'limit' || column === 'offset') continue;
    if (!value.startsWith('eq.')) throw new Error(`the static demo cannot filter with "${value}"`);
    const wanted = value.slice(3);
    rows = rows.filter((row) => String(row[column]) === wanted);
  }
  const order = url.searchParams.get('order');
  if (order) {
    const keys = order.split(',').map((part) => part.split('.'));
    rows = [...rows].sort((a, b) => {
      for (const [column, direction] of keys) {
        const [x, y] = [a[column!], b[column!]];
        if (x === y) continue;
        const less = typeof x === 'number' && typeof y === 'number' ? x < y : String(x) < String(y);
        return (less ? -1 : 1) * (direction === 'desc' ? -1 : 1);
      }
      return 0;
    });
  }
  const limit = url.searchParams.get('limit');
  if (limit) rows = rows.slice(0, Number(limit));
  return new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
