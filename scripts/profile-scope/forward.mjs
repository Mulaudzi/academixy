/** Test-side interception only. Never replay a mutation after a transport error. */
export function forwardProfileRequest(route, headers = {}) {
  return route.fetch({
    headers: {...route.request().headers(), ...headers, connection: 'close'},
    maxRetries: 0,
    maxRedirects: 0,
    timeout: 15000,
  });
}
