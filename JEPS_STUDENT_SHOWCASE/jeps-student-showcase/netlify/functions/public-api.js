/**
 * public-api.js — Gerbang API awam (GET sahaja, baca sahaja)
 * URL: /api/public?action=getPublicGallery&page=1
 */
const { callGas, fromGas, fail, clientIp, rateLimit, HttpError } = require('../lib/gas');

const ACTIONS = new Set([
  'getHomeData', 'getPublicGallery', 'searchGallery', 'getGalleryDetail', 'getFeaturedWorks',
  'getStatistics', 'getSubjects', 'getClasses', 'getCategories', 'getFilters',
  'getStudentPortfolio', 'getPortfolioList', 'getSettings'
]);

const PARAMS = new Set(['q', 'student', 'tahun', 'kelas', 'subjek', 'kategori', 'from', 'to', 'sort', 'page', 'limit', 'id', 'collection', 'featured']);

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return fail(405, 'Kaedah tidak dibenarkan.');

  const q = event.queryStringParameters || {};
  const action = String(q.action || '');
  if (!ACTIONS.has(action)) return fail(400, 'Tindakan tidak sah.');

  const ip = clientIp(event);
  if (!rateLimit(`pub:${ip}`, 180)) return fail(429, 'Terlalu banyak permintaan. Sila tunggu sebentar.');

  const params = {};
  for (const [k, v] of Object.entries(q)) {
    if (k !== 'action' && PARAMS.has(k)) params[k] = String(v).slice(0, 120);
  }

  try {
    const r = await callGas(action, params, { ip });
    return fromGas(r, { 'Cache-Control': 'public, max-age=30' });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (!(e instanceof HttpError)) console.error(e);
    return fail(status, e instanceof HttpError ? e.message : 'Ralat pelayan.');
  }
};
