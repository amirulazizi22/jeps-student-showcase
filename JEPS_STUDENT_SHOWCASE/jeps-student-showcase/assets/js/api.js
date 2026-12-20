/**
 * api.js — Klien API awam (melalui Netlify Function /api/public)
 * Tiada kunci rahsia di sini. Respons di-cache dalam memori 60 saat untuk kurangkan panggilan.
 */
const BASE = '/api/public';
const memo = new Map();
const TTL = 60 * 1000;

export async function api(action, params = {}, { cache = true } = {}) {
  const qs = new URLSearchParams({ action });
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const url = `${BASE}?${qs.toString()}`;

  if (cache && memo.has(url)) {
    const hit = memo.get(url);
    if (Date.now() - hit.t < TTL) return hit.data;
  }

  let res;
  try {
    res = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch {
    throw new Error('Tidak dapat menghubungi pelayan. Semak sambungan internet anda.');
  }
  let json;
  try { json = await res.json(); } catch { throw new Error('Respons pelayan tidak sah. Cuba lagi sebentar.'); }
  if (!json.success) throw new Error(json.message || 'Ralat tidak diketahui.');
  if (cache) memo.set(url, { t: Date.now(), data: json.data });
  return json.data;
}
