// Shared Airtable helpers for the DatabaseMaps sync scripts.
// Never log the token or the Authorization header.

const DEFAULT_MAX_ATTEMPTS = 6;
const DEFAULT_BACKOFF_CAP_MS = 30_000;
const RETRY_AFTER_CAP_MS = 120_000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status) {
  return status === 429 || (status >= 500 && status <= 599);
}

function delayFromRetryAfter(header) {
  if (!header) return null;
  const asSeconds = Number(header);
  if (Number.isFinite(asSeconds) && asSeconds >= 0) {
    return Math.min(RETRY_AFTER_CAP_MS, asSeconds * 1000);
  }
  const asDate = Date.parse(header);
  if (!Number.isNaN(asDate)) {
    return Math.min(RETRY_AFTER_CAP_MS, Math.max(0, asDate - Date.now()));
  }
  return null;
}

function delayForAttempt(attempt, retryAfterHeader) {
  const fromHeader = delayFromRetryAfter(retryAfterHeader);
  if (fromHeader != null) return fromHeader;
  // attempt is the failed try, 1-based: 1s, 2s, 4s, 8s, 16s, ...
  const exp = Math.min(DEFAULT_BACKOFF_CAP_MS, 1000 * 2 ** (attempt - 1));
  const jitter = Math.floor(Math.random() * 250);
  return exp + jitter;
}

async function airtableGetJson(url, token, { maxAttempts = DEFAULT_MAX_ATTEMPTS } = {}) {
  if (!token) {
    throw new Error("Missing AIRTABLE_TOKEN environment variable.");
  }

  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.ok) {
      return res.json();
    }

    const body = await res.text();
    lastError = new Error(`Airtable API error ${res.status}: ${body}`);

    if (!isRetryableStatus(res.status) || attempt === maxAttempts) {
      throw lastError;
    }

    const delayMs = delayForAttempt(attempt, res.headers.get("Retry-After"));
    console.warn(
      `Airtable ${res.status} on attempt ${attempt}/${maxAttempts}; retrying in ${delayMs}ms.`
    );
    await sleep(delayMs);
  }

  throw lastError;
}

async function fetchAllRecords({ baseId, tableName, fields, token, pauseMs = 250 }) {
  const records = [];
  let offset;

  do {
    const params = new URLSearchParams({ pageSize: "100" });
    fields.forEach((f) => params.append("fields[]", f));
    if (offset) params.set("offset", offset);

    const url = `https://api.airtable.com/v0/${baseId}/${encodeURIComponent(tableName)}?${params.toString()}`;
    const data = await airtableGetJson(url, token);
    records.push(...data.records);
    offset = data.offset;
    if (offset) await sleep(pauseMs);
  } while (offset);

  return records;
}

module.exports = {
  airtableGetJson,
  fetchAllRecords,
  isRetryableStatus,
  delayFromRetryAfter,
  delayForAttempt,
  DEFAULT_MAX_ATTEMPTS,
};
