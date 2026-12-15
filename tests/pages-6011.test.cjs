const test = require('node:test');
const assert = require('node:assert/strict');
const { createLandingMetrics } = require('../js/landing-metrics.js');
const FlywheelRenderer = require('../flywheel/renderer.js');
const FreeTierFeedStatus = require('../tribute/feed-status.js');

function makeDocument() {
  const ids = ['tViews', 'tUniques', 'tRefs', 'tFb', 'tNote'];
  const elements = Object.fromEntries(ids.map(id => [id, { textContent: '', innerHTML: '' }]));
  return { getElementById: id => elements[id], elements };
}

function makeDeps(fetchImpl, overrides = {}) {
  return {
    fetchImpl,
    document: makeDocument(),
    origin: 'https://example.test',
    setTimeoutImpl: overrides.setTimeoutImpl || setTimeout,
    clearTimeoutImpl: overrides.clearTimeoutImpl || clearTimeout,
    AbortControllerImpl: AbortController
  };
}

test('traffic loader uses an origin-rooted no-store URL and renders validated counts', async () => {
  const calls = [];
  const deps = makeDeps(async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      json: async () => ({
        schema: 'traffic-feed/1',
        generated_at: '2026-12-02T07:04:52Z',
        source: 'fixture',
        views: { count: 3, uniques: 2 },
        referrers: []
      })
    };
  });
  const metrics = createLandingMetrics(deps);
  const result = await metrics.loadTraffic();

  assert.equal(result.ok, true);
  assert.equal(calls[0].url, 'https://example.test/data/traffic-feed.json');
  assert.equal(calls[0].options.cache, 'no-store');
  assert.equal(deps.document.elements.tViews.textContent, '3');
  assert.equal(deps.document.elements.tUniques.textContent, '2');
  assert.match(deps.document.elements.tNote.textContent, /2026-12-02/);
});

test('traffic loader exposes a terminal timeout state for a stalled request', async () => {
  const deps = makeDeps(async (_url, options) => {
    if (options.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    return new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    });
  }, {
    setTimeoutImpl: callback => { callback(); return 1; },
    clearTimeoutImpl: () => {}
  });
  const metrics = createLandingMetrics(deps);
  const result = await metrics.loadTraffic();

  assert.equal(result.ok, false);
  assert.match(deps.document.elements.tNote.textContent, /timed out after 10 seconds/);
  assert.match(deps.document.elements.tNote.textContent, /Current traffic is unknown/);
});

test('FLY-020 structured activity renders actor, event and JSON body safely', () => {
  const html = FlywheelRenderer.renderActivityLine({
    ts: '2026-12-01T21:44:17Z',
    actor: 'chatgpt-github',
    event: 'registration_payload_ready',
    body: { target: 'kiroween', challenge_id: 31667, safe: '<tag>' }
  });

  assert.match(html, /chatgpt-github/);
  assert.match(html, /registration_payload_ready/);
  assert.match(html, /&quot;challenge_id&quot;:31667/);
  assert.match(html, /&lt;tag&gt;/);
  assert.doesNotMatch(html, /\[object Object\]/);
});

test('FLY-020 renderer retains the legacy from/raw shape', () => {
  const html = FlywheelRenderer.renderActivityLine({ from: 'legacy-actor', raw: 'legacy body' });
  assert.match(html, /legacy-actor/);
  assert.match(html, /legacy body/);
});

test('Free-Tier status marks stale empty snapshots as unknown rather than zero', () => {
  const status = FreeTierFeedStatus.classify(
    { generated_at: '2026-10-23T00:00:00Z', sessions: [] },
    Date.parse('2026-12-08T00:00:00Z'),
    () => 'STALE'
  );
  assert.equal(status.freshness, 'STALE');
  assert.equal(status.hasRows, false);
  assert.equal(status.label, 'STALE · NO VALIDATED SESSION FEED');
});

test('Free-Tier fresh empty snapshots remain unavailable rather than zero', () => {
  const status = FreeTierFeedStatus.classify(
    { generated_at: '2026-12-08T00:00:00Z', sessions: [] },
    Date.parse('2026-12-08T00:00:00Z'),
    () => 'fresh'
  );
  assert.equal(status.label, 'NO VALIDATED SESSION FEED');
});
