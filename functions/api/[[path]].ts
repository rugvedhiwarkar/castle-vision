/** Any other /api address is a 404, not the app's page (which Pages serves for unknown paths). */
export const onRequest = (): Response =>
  new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
