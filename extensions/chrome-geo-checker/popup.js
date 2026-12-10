async function run() {
  const pill = document.getElementById('status-pill');
  const urlBox = document.getElementById('url-box');
  const scoreRow = document.getElementById('score-row');
  const checksEl = document.getElementById('checks');
  const errBox = document.getElementById('error-box');

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const rawUrl = tab?.url || '';
  if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
    urlBox.textContent = rawUrl || 'Unsupported browser tab';
    pill.textContent = 'Unavailable';
    pill.className = 'pill err';
    errBox.hidden = false;
    errBox.textContent = 'Open any public http(s) webpage to inspect GEO & AI Crawler readiness.';
    return;
  }

  urlBox.textContent = rawUrl;
  document.getElementById('link-geo').href =
    `https://prismuv.com/geo-audit?url=${encodeURIComponent(rawUrl)}`;
  document.getElementById('link-adsense').href =
    `https://prismuv.com/adsense-ivt-checker?url=${encodeURIComponent(rawUrl)}`;

  // Local DOM checks via activeTab scripting
  let domStats = { words: 0, schemas: 0, hasOgImage: false };
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const text = (document.body?.innerText || '').trim();
        const words = text ? text.split(/\s+/).length : 0;
        const schemas = document.querySelectorAll('script[type="application/ld+json"]').length;
        const hasOgImage = Boolean(document.querySelector('meta[property="og:image"]')?.getAttribute('content'));
        return { words, schemas, hasOgImage };
      },
    });
    if (result) domStats = result;
  } catch {
    // Non-fatal fallback
  }

  document.getElementById('dom-words').textContent = String(domStats.words || 0);
  document.getElementById('chk-schema').textContent = domStats.schemas > 0 ? `${domStats.schemas} JSON-LD` : 'Missing';
  document.getElementById('chk-og').textContent = domStats.hasOgImage ? 'Present' : 'Missing';

  try {
    const resp = await fetch('https://prismuv.com/v1/public/geo-audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: rawUrl }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.detail || `HTTP ${resp.status}`);
    }
    const score = Number(data.readiness_score ?? 0);
    document.getElementById('geo-score').textContent = `${score}/100`;
    if (typeof data.word_count === 'number' && data.word_count > 0) {
      document.getElementById('dom-words').textContent = String(data.word_count);
    }

    const metrics = data.metrics || {};
    const llmsStatus = Number(metrics.llms_status || 0);
    document.getElementById('chk-llms').textContent =
      llmsStatus === 200 ? 'Found (200)' : (llmsStatus > 0 ? `HTTP ${llmsStatus}` : 'Missing');

    const bots = data.bot_access || {};
    if (Object.keys(bots).length === 0) {
      document.getElementById('chk-bots').textContent = 'Unknown';
    } else {
      const oaiOk = bots['OAI-SearchBot'] !== 'blocked';
      const claudeOk = bots['ClaudeBot'] !== 'blocked';
      document.getElementById('chk-bots').textContent =
        oaiOk && claudeOk ? 'Allowed' : `${!oaiOk ? 'OAI Blocked ' : ''}${!claudeOk ? 'Claude Blocked' : ''}`.trim();
    }

    scoreRow.hidden = false;
    checksEl.hidden = false;
    pill.textContent = score >= 80 ? 'AI Ready' : 'Needs Fixes';
    pill.className = score >= 80 ? 'pill ok' : 'pill';
  } catch (err) {
    scoreRow.hidden = false;
    checksEl.hidden = false;
    pill.textContent = 'Offline / Error';
    pill.className = 'pill err';
    errBox.hidden = false;
    errBox.textContent = `Remote GEO probe failed (${err?.message || 'network'}). DOM checks still shown above.`;
  }
}

document.addEventListener('DOMContentLoaded', run);
