// One site, one address: send www.socialmate.org to socialmate.org (same path + query).
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.hostname === 'www.socialmate.org') {
    url.hostname = 'socialmate.org';
    url.protocol = 'https:';
    url.port = '';
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
}
