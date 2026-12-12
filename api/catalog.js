import { catalogHandler } from '../server/app.js';

export default function catalog(req, res) {
  const url = new URL(req.url, 'https://checkpoint.invalid');
  if (url.pathname === '/api/catalog') {
    const path = url.searchParams.get('_route') || '';
    url.searchParams.delete('_route');
    req.url = '/api/catalog/' + path + url.search;
  }
  return catalogHandler(req, res);
}
