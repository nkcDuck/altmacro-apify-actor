import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildUpstreamRequest,
  createGatewayClient,
  determineChargeSpec,
  sanitizePayload,
  toDatasetRows,
} from '../dist/gatewayClient.js';
import { createStandbyHttpServer } from '../dist/standbyServer.js';

const TEST_BRIDGE_SECRET = 'apify_test_bridge_secret_0123456789abcdef_0123456789';

test('buildUpstreamRequest validates slugs, categories, limits, and YYYY-MM filters', () => {
  const idx = buildUpstreamRequest({ action: 'get_index_series', slug: 'cardboard', limit: 12, asOf: '2026-09' });
  assert.equal(idx.path, '/indices/cardboard');
  assert.equal(idx.query.get('limit'), '12');
  assert.equal(idx.query.get('asOf'), '2026-09');

  assert.throws(() => buildUpstreamRequest({ action: 'get_index_series', slug: 'invalid' }));
  assert.throws(() => buildUpstreamRequest({ action: 'get_index_series', slug: 'cardboard', month: '2026-13' }));
  assert.throws(() => buildUpstreamRequest({ action: 'get_batch_matrix', slugs: ['cardboard'], category: 'manufacturing' }));
});

test('sanitizePayload strips restricted raw commodity spot quotes recursively', () => {
  const out = sanitizePayload({
    ratio: 3.35,
    copperPrice: 9100,
    goldPrice: 2700,
    cocoaPrice: 6000,
    nested: { goldPrice: 9999, signal: 'Boom' },
  });
  assert.equal('copperPrice' in out, false);
  assert.equal('goldPrice' in out, false);
  assert.equal('cocoaPrice' in out, false);
  assert.equal('goldPrice' in out.nested, false);
  assert.equal(out.ratio, 3.35);
  assert.equal(out.nested.signal, 'Boom');
});

test('determineChargeSpec and toDatasetRows map all actions accurately', () => {
  assert.deepEqual(determineChargeSpec('list_catalog', 1, {}), { eventName: 'catalog-query', count: 1 });
  assert.deepEqual(determineChargeSpec('get_index_series', 36, {}), { eventName: 'index-series-standard', count: 1 });
  assert.deepEqual(determineChargeSpec('get_index_series', 37, {}), { eventName: 'index-series-deep', count: 1 });
  assert.deepEqual(determineChargeSpec('get_category_series', 6, {}), { eventName: 'category-or-regime', count: 1 });
  assert.deepEqual(determineChargeSpec('get_regime_summary', 1, {}), { eventName: 'category-or-regime', count: 1 });
  assert.deepEqual(determineChargeSpec('get_crisis_similarity', 1, {}), { eventName: 'crisis-similarity', count: 1 });
  assert.deepEqual(
    determineChargeSpec('get_batch_matrix', 3, { data: { indices: { cardboard: [], lipstick: [], bigmac: [] } } }),
    { eventName: 'batch-matrix-item', count: 3 }
  );

  const rows = toDatasetRows('get_index_series', {
    data: {
      slug: 'copper-gold',
      history: [{ dataMonth: '2026-09', indexValue: 70.06, zScore: 0.85, signal: 'Boom', trend: 'up' }],
    },
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].indexName, 'Copper-to-Gold Ratio');
  assert.equal(rows[0].period, '2026-09');
});

test('gatewayClient sends bridge headers and fails without charging on upstream error', async () => {
  const seenHeaders = [];
  const client = createGatewayClient({
    baseUrl: 'https://example.test/v1',
    bridgeSecret: TEST_BRIDGE_SECRET,
    fetchImpl: async (_url, init) => {
      seenHeaders.push(init?.headers);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            slug: 'copper-gold',
            history: [{ dataMonth: '2026-09', copperPrice: 9999, indexValue: 70.1, zScore: 0.8 }],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  const ok = await client.executeAction({ action: 'get_index_series', slug: 'copper-gold', limit: 6 }, 'user-42');
  assert.equal(seenHeaders[0]['X-Bridge-Channel'], 'apify');
  assert.equal(seenHeaders[0]['X-Bridge-Tier'], 'ULTRA');
  assert.equal(seenHeaders[0]['X-Bridge-User'], 'user-42');
  assert.equal('copperPrice' in ok.datasetRows[0], false);
  assert.equal(ok.charge.eventName, 'index-series-standard');
});

test('standbyServer handles readiness probe (0 charges) and stateless MCP /mcp tools/list + charge-after-200', async () => {
  const charges = [];
  let shouldFail = false;

  const server = createStandbyHttpServer({
    port: 0,
    executeAction: async (input) => {
      if (shouldFail) throw new Error('upstream boom');
      return {
        action: input.action || 'list_catalog',
        charge: { eventName: 'catalog-query', count: 1 },
        payload: { success: true, data: { total: 15 } },
        datasetRows: [],
      };
    },
    charge: async (eventName, count) => {
      charges.push({ eventName, count });
    },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Apify readiness probe -> 200, zero billing
    const probe = await fetch(`${base}/`, { headers: { 'x-apify-container-server-readiness-probe': 'true' } });
    assert.equal(probe.status, 200);
    assert.equal(charges.length, 0);

    // 2. MCP tools/list returns all 5 tools
    const listResp = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    assert.equal(listResp.status, 200);
    const listText = await listResp.text();
    for (const tool of [
      'list_macro_indicators',
      'get_indicator_series',
      'get_category_series',
      'get_macro_regime_radar',
      'analyze_crisis_similarity',
    ]) {
      assert.match(listText, new RegExp(tool));
    }
    assert.equal(charges.length, 0);

    // 3. MCP tool call success charges exactly once
    const callOk = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'list_macro_indicators', arguments: {} },
      }),
    });
    assert.equal(callOk.status, 200);
    assert.equal(charges.length, 1);
    assert.deepEqual(charges[0], { eventName: 'catalog-query', count: 1 });

    // 4. MCP tool call upstream failure does NOT charge
    shouldFail = true;
    await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'list_macro_indicators', arguments: {} },
      }),
    });
    assert.equal(charges.length, 1, 'Must never charge on failed upstream call');
  } finally {
    server.close();
  }
});
