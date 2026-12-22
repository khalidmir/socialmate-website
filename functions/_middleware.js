// One site, one address: send www.socialmate.org to socialmate.org (same path + query).
// _routes.json must include "/*" for this to run on page requests.
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.hostname === 'www.socialmate.org') {
    url.hostname = 'socialmate.org';
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
}
