// Use the global fetch provided by Node 18+ in Netlify Functions runtime.
// Avoid requiring 'node-fetch' which may be ESM-only and lead to runtime import issues.
const fetch = globalThis.fetch;

// Environment variables expected:
// GITHUB_TOKEN - Personal access token with repo scope to commit a file
// GITHUB_REPO - owner/repo (e.g. Thalanas110/NewWeatherPWA)
// ALERTS_FILE_PATH - path in the repo to store alerts (default: data/owm-alerts.json)

const REPO = process.env.GITHUB_REPO;
const TOKEN = process.env.GITHUB_TOKEN;
const ALERTS_PATH = process.env.ALERTS_FILE_PATH || 'data/owm-alerts.json';

const GITHUB_API = 'https://api.github.com';

async function getFile() {
  const url = `${GITHUB_API}/repos/${REPO}/contents/${ALERTS_PATH}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `token ${TOKEN}`,
      Accept: 'application/vnd.github.v3+json',
    },
  });

  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub getFile failed: ${res.status} ${res.statusText}`);
  return res.json();
}

async function putFile(contentBase64, sha, message) {
  const url = `${GITHUB_API}/repos/${REPO}/contents/${ALERTS_PATH}`;
  const body = {
    message: message || 'Update OpenWeather alerts',
    content: contentBase64,
  };
  if (sha) body.sha = sha;

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `token ${TOKEN}`,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) throw new Error(`GitHub putFile failed: ${res.status} ${res.statusText}`);
  return res.json();
}

exports.handler = async function (event, context) {
  if (!REPO || !TOKEN) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'GITHUB_REPO and GITHUB_TOKEN must be set in environment' }),
    };
  }

  try {
    if (event.httpMethod === 'POST') {
      // OpenWeather will POST alert JSON to this endpoint
      const payload = JSON.parse(event.body || '{}');

      const existing = await getFile();
      let alerts = [];
      let sha = null;

      if (existing && existing.content) {
        const buf = Buffer.from(existing.content, 'base64');
        try {
          alerts = JSON.parse(buf.toString('utf8')) || [];
        } catch (e) {
          alerts = [];
        }
        sha = existing.sha;
      }

      // Append new alert with received timestamp
      const entry = { received_at: Date.now(), payload };
      alerts.unshift(entry);

      // Keep the most recent 100 alerts
      alerts = alerts.slice(0, 100);

      const contentBase64 = Buffer.from(JSON.stringify(alerts, null, 2)).toString('base64');
      await putFile(contentBase64, sha, `Add OpenWeather alert ${entry.received_at}`);

      return { statusCode: 200, body: JSON.stringify({ ok: true }) };
    }

    if (event.httpMethod === 'GET') {
      const existing = await getFile();
      if (!existing || !existing.content) {
        return { statusCode: 200, body: JSON.stringify([]) };
      }
      const buf = Buffer.from(existing.content, 'base64');
      return { statusCode: 200, body: buf.toString('utf8') };
    }

    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  } catch (err) {
    console.error('owm-alerts function error', err);
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};
