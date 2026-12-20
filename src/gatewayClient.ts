import {
  ALL_CATEGORIES,
  ActorAction,
  GATEWAY_BASE_URL,
  INDICATORS,
  MONTH_PATTERN,
  MacroActionInput,
  PPE_EVENTS,
  PpeEventName,
  REDACTED_FIELDS,
} from './constants.js';

export interface ChargeSpec {
  eventName: PpeEventName;
  count: number;
}

export interface GatewayExecutionResult {
  action: ActorAction;
  charge: ChargeSpec;
  payload: Record<string, unknown>;
  datasetRows: Array<Record<string, unknown>>;
}

export function sanitizePayload<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizePayload(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_FIELDS.has(key)) continue;
      out[key] = sanitizePayload(val);
    }
    return out as T;
  }
  return value;
}

function validateMonthField(val: string | undefined, name: string): string | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const trimmed = String(val).trim();
  if (!MONTH_PATTERN.test(trimmed)) {
    throw new Error(`Invalid ${name} "${val}". Expected YYYY-MM format (e.g. 2026-09).`);
  }
  return trimmed;
}

function normalizeCategory(raw: string | undefined): string | undefined {
  if (!raw || raw.trim() === '' || raw.trim().toLowerCase() === 'all') return undefined;
  const alias: Record<string, string> = {
    '1': 'consumer',
    consumer: 'consumer',
    '2': 'manufacturing',
    manufacturing: 'manufacturing',
    '3': 'commodities',
    commodities: 'commodities',
    '4': 'labor-credit',
    'labor-credit': 'labor-credit',
  };
  const mapped = alias[raw.trim().toLowerCase()];
  if (!mapped) {
    throw new Error(`Invalid category "${raw}". Valid values: ${ALL_CATEGORIES.join(', ')} (or all).`);
  }
  return mapped;
}

export function buildUpstreamRequest(rawInput: MacroActionInput): {
  action: ActorAction;
  path: string;
  query: URLSearchParams;
  effectiveLimit: number;
} {
  const action: ActorAction = rawInput.action ?? 'get_index_series';
  const query = new URLSearchParams();

  const month = validateMonthField(rawInput.month, 'month');
  const asOf = validateMonthField(rawInput.asOf, 'asOf');
  const fromMonth = validateMonthField(rawInput.fromMonth, 'fromMonth');
  const toMonth = validateMonthField(rawInput.toMonth, 'toMonth');

  if (month) query.set('month', month);
  if (asOf) query.set('asOf', asOf);
  if (fromMonth) query.set('fromMonth', fromMonth);
  if (toMonth) query.set('toMonth', toMonth);

  const requestedLimit = Number.isFinite(rawInput.limit) ? Number(rawInput.limit) : 6;

  switch (action) {
    case 'list_catalog': {
      const cat = normalizeCategory(rawInput.category);
      if (cat) query.set('category', cat);
      return { action, path: '/catalog', query, effectiveLimit: 1 };
    }
    case 'get_index_series': {
      const slug = (rawInput.slug || 'cardboard').trim().toLowerCase();
      if (!(slug in INDICATORS)) {
        throw new Error(`Unknown index slug "${rawInput.slug}".`);
      }
      const limit = Math.max(1, Math.min(Math.floor(requestedLimit), 120));
      query.set('limit', String(limit));
      return { action, path: `/indices/${encodeURIComponent(slug)}`, query, effectiveLimit: limit };
    }
    case 'get_category_series': {
      const cat = normalizeCategory(rawInput.category) ?? 'manufacturing';
      const limit = Math.max(1, Math.min(Math.floor(requestedLimit), 24));
      query.set('limit', String(limit));
      return { action, path: `/categories/${encodeURIComponent(cat)}`, query, effectiveLimit: limit };
    }
    case 'get_regime_summary': {
      const cat = normalizeCategory(rawInput.category);
      if (cat) query.set('category', cat);
      return { action, path: '/regime-summary', query, effectiveLimit: 1 };
    }
    case 'get_crisis_similarity': {
      return { action, path: '/crisis-similarity', query, effectiveLimit: 1 };
    }
    case 'get_batch_matrix': {
      const explicitSlugs = Array.isArray(rawInput.slugs)
        ? rawInput.slugs.map((s) => s.trim().toLowerCase()).filter(Boolean)
        : [];
      const cat = normalizeCategory(rawInput.category);
      if (explicitSlugs.length > 0 && cat) {
        throw new Error('Cannot combine slugs and category on get_batch_matrix.');
      }
      if (explicitSlugs.length > 0) {
        for (const s of explicitSlugs) {
          if (!(s in INDICATORS)) throw new Error(`Unknown index slug "${s}" in slugs.`);
        }
        query.set('slugs', explicitSlugs.join(','));
      } else if (cat) {
        query.set('category', cat);
      }
      const limit = Math.max(1, Math.min(Math.floor(requestedLimit), 24));
      query.set('limit', String(limit));
      return { action, path: '/batch', query, effectiveLimit: limit };
    }
    default:
      throw new Error(`Unsupported action "${String(action)}".`);
  }
}

export function determineChargeSpec(
  action: ActorAction,
  effectiveLimit: number,
  payload: Record<string, unknown>
): ChargeSpec {
  switch (action) {
    case 'list_catalog':
      return { eventName: PPE_EVENTS.CATALOG_QUERY, count: 1 };
    case 'get_index_series':
      return {
        eventName:
          effectiveLimit > 36 ? PPE_EVENTS.INDEX_SERIES_DEEP : PPE_EVENTS.INDEX_SERIES_STANDARD,
        count: 1,
      };
    case 'get_category_series':
    case 'get_regime_summary':
      return { eventName: PPE_EVENTS.CATEGORY_OR_REGIME, count: 1 };
    case 'get_crisis_similarity':
      return { eventName: PPE_EVENTS.CRISIS_SIMILARITY, count: 1 };
    case 'get_batch_matrix': {
      const data = (payload.data as Record<string, unknown> | undefined) ?? {};
      const indicesMap = (data.indices as Record<string, unknown> | undefined) ?? {};
      const itemCount = Math.max(1, Object.keys(indicesMap).length);
      return { eventName: PPE_EVENTS.BATCH_MATRIX_ITEM, count: itemCount };
    }
  }
}

function periodOf(rec: Record<string, unknown>): string | null {
  if (typeof rec.dataMonth === 'string') return rec.dataMonth;
  if (typeof rec.dataQuarter === 'string') return rec.dataQuarter;
  if (typeof rec.sourceDate === 'string') return rec.sourceDate;
  if (typeof rec.timestamp === 'string') return rec.timestamp.slice(0, 10);
  return null;
}

export function toDatasetRows(
  action: ActorAction,
  payload: Record<string, unknown>
): Array<Record<string, unknown>> {
  const data = (payload.data as Record<string, unknown> | undefined) ?? {};

  if (action === 'list_catalog') {
    const indices = Array.isArray(data.indices) ? data.indices : [];
    return indices.map((raw) => {
      const item = raw as Record<string, unknown>;
      const slug = String(item.slug ?? '');
      return {
        action,
        slug,
        indexName: item.name ?? INDICATORS[slug]?.name ?? slug,
        category: item.category ?? INDICATORS[slug]?.category ?? null,
        dimension: item.dimension ?? null,
        licenseClass: item.licenseClass ?? null,
        period: null,
        indexValue: null,
        zScore: null,
        signal: null,
        trend: null,
        regime: null,
        raw: item,
      };
    });
  }

  if (action === 'get_index_series') {
    const slug = String(data.slug ?? '');
    const meta = INDICATORS[slug];
    const history = Array.isArray(data.history) ? data.history : [];
    return history.map((raw) => {
      const rec = raw as Record<string, unknown>;
      return {
        action,
        slug,
        indexName: meta?.name ?? slug,
        category: meta?.category ?? null,
        period: periodOf(rec),
        indexValue: typeof rec.indexValue === 'number' ? rec.indexValue : null,
        zScore: typeof rec.zScore === 'number' ? rec.zScore : null,
        signal: rec.signal ?? null,
        trend: rec.trend ?? null,
        regime: null,
        ...rec,
      };
    });
  }

  if (action === 'get_category_series' || action === 'get_batch_matrix') {
    const indicesMap = (data.indices as Record<string, unknown> | undefined) ?? {};
    const rows: Array<Record<string, unknown>> = [];
    for (const [slug, arr] of Object.entries(indicesMap)) {
      const meta = INDICATORS[slug];
      const list = Array.isArray(arr) ? arr : [];
      for (const raw of list) {
        const rec = raw as Record<string, unknown>;
        rows.push({
          action,
          slug,
          indexName: meta?.name ?? slug,
          category: meta?.category ?? null,
          period: periodOf(rec),
          indexValue: typeof rec.indexValue === 'number' ? rec.indexValue : null,
          zScore: typeof rec.zScore === 'number' ? rec.zScore : null,
          signal: rec.signal ?? null,
          trend: rec.trend ?? null,
          regime: null,
          ...rec,
        });
      }
    }
    return rows;
  }

  if (action === 'get_regime_summary') {
    const indicesMap = (data.indices as Record<string, unknown> | undefined) ?? {};
    const overallRegime = data.overallRegime ?? null;
    return Object.entries(indicesMap).map(([slug, raw]) => {
      const rec = raw as Record<string, unknown>;
      const meta = INDICATORS[slug];
      return {
        action,
        slug,
        indexName: meta?.name ?? slug,
        category: meta?.category ?? null,
        period: rec.dataMonth ?? null,
        indexValue: typeof rec.indexValue === 'number' ? rec.indexValue : null,
        zScore: typeof rec.zScore === 'number' ? rec.zScore : null,
        signal: rec.signal ?? null,
        trend: rec.trend ?? null,
        regime: overallRegime,
        stance: rec.stance ?? null,
      };
    });
  }

  // get_crisis_similarity
  const comparisons = Array.isArray(data.comparisons) ? data.comparisons : [];
  const closest = (data.closestCrisis as Record<string, unknown> | undefined) ?? null;
  if (comparisons.length === 0) {
    return [
      {
        action,
        slug: 'crisis-similarity',
        indexName: 'Historical Crisis Similarity',
        category: 'cross-asset',
        period: data.window ?? null,
        indexValue: null,
        zScore: null,
        signal: null,
        trend: null,
        regime: closest?.name ?? null,
        dimensionsAvailable: data.dimensionsAvailable ?? 0,
      },
    ];
  }
  return comparisons.map((raw) => {
    const comp = raw as Record<string, unknown>;
    return {
      action,
      slug: comp.id ?? 'crisis',
      indexName: comp.name ?? null,
      category: 'crisis-similarity',
      period: comp.period ?? null,
      indexValue: typeof comp.similarityPct === 'number' ? comp.similarityPct : null,
      zScore: typeof comp.cosineSimilarity === 'number' ? comp.cosineSimilarity : null,
      signal: comp.id === closest?.id ? 'Closest Match' : 'Comparison',
      trend: null,
      regime: comp.name ?? null,
      topDrivers: comp.topDrivers ?? [],
    };
  });
}

export interface GatewayClientOptions {
  baseUrl?: string;
  bridgeSecret?: string;
  bridgeUser?: string;
  fetchImpl?: typeof fetch;
}

export function createGatewayClient(options: GatewayClientOptions = {}) {
  const baseUrl = (options.baseUrl ?? process.env.ALTMACRO_GATEWAY_URL ?? GATEWAY_BASE_URL).replace(
    /\/+$/,
    ''
  );
  const fetchFn = options.fetchImpl ?? fetch;

  async function executeAction(
    rawInput: MacroActionInput,
    callerUser?: string
  ): Promise<GatewayExecutionResult> {
    const bridgeSecret = (options.bridgeSecret ?? process.env.STALTER_APIFY_BRIDGE_SECRET ?? '').trim();
    if (bridgeSecret.length < 32) {
      throw new Error(
        'Missing or invalid STALTER_APIFY_BRIDGE_SECRET environment variable (must be >= 32 characters).'
      );
    }

    const built = buildUpstreamRequest(rawInput);
    const qs = built.query.toString();
    const url = `${baseUrl}${built.path}${qs ? `?${qs}` : ''}`;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Bridge-Channel': 'apify',
      'X-Bridge-Secret': bridgeSecret,
      'X-Bridge-Tier': 'ULTRA',
      'X-Bridge-User': callerUser || options.bridgeUser || process.env.APIFY_USER_ID || 'apify-actor',
    };

    let lastError: Error | null = null;
    let payload: Record<string, unknown> | null = null;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const resp = await fetchFn(url, { method: 'GET', headers });
        if (resp.ok) {
          const parsed = (await resp.json()) as Record<string, unknown>;
          payload = sanitizePayload(parsed);
          break;
        }
        const bodyText = await resp.text();
        lastError = new Error(`Upstream gateway returned HTTP ${resp.status}: ${bodyText.slice(0, 300)}`);
        if ((resp.status === 502 || resp.status === 503 || resp.status === 504) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        throw lastError;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt === 0 && !/HTTP 4\d\d/.test(lastError.message)) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        throw lastError;
      }
    }

    if (!payload) {
      throw lastError ?? new Error('No response from upstream gateway.');
    }

    const charge = determineChargeSpec(built.action, built.effectiveLimit, payload);
    const datasetRows = toDatasetRows(built.action, payload);
    return { action: built.action, charge, payload, datasetRows };
  }

  return { executeAction };
}
