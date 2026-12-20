export const GATEWAY_BASE_URL =
  'https://us-east1-stock-asset-tracker-v2.cloudfunctions.net/altIndicesApi/v1';

export const REDACTED_FIELDS = new Set(['copperPrice', 'goldPrice', 'cocoaPrice']);

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const ALL_CATEGORIES = ['consumer', 'manufacturing', 'commodities', 'labor-credit'] as const;
export type AltCategory = (typeof ALL_CATEGORIES)[number];

export const PPE_EVENTS = {
  ACTOR_START: 'apify-actor-start',
  CATALOG_QUERY: 'catalog-query',
  INDEX_SERIES_STANDARD: 'index-series-standard',
  INDEX_SERIES_DEEP: 'index-series-deep',
  CATEGORY_OR_REGIME: 'category-or-regime',
  CRISIS_SIMILARITY: 'crisis-similarity',
  BATCH_MATRIX_ITEM: 'batch-matrix-item',
} as const;

export type PpeEventName = (typeof PPE_EVENTS)[keyof typeof PPE_EVENTS];

export interface IndicatorMeta {
  slug: string;
  name: string;
  dimension: 1 | 2 | 3 | 4;
  category: AltCategory;
  polarity: 'pro-cyclical' | 'counter-cyclical' | 'two-sided-stress' | 'fx-valuation';
}

export const INDICATORS: Record<string, IndicatorMeta> = {
  lipstick: {
    slug: 'lipstick',
    name: 'Lipstick Index',
    dimension: 1,
    category: 'consumer',
    polarity: 'counter-cyclical',
  },
  underwear: {
    slug: 'underwear',
    name: "Men's Underwear Index",
    dimension: 1,
    category: 'consumer',
    polarity: 'pro-cyclical',
  },
  'rv-leisure': {
    slug: 'rv-leisure',
    name: 'RV & Leisure Durable Index',
    dimension: 1,
    category: 'consumer',
    polarity: 'pro-cyclical',
  },
  'alcohol-scissors': {
    slug: 'alcohol-scissors',
    name: 'Champagne Index & US Alcohol Trading-Down',
    dimension: 1,
    category: 'consumer',
    polarity: 'pro-cyclical',
  },
  cardboard: {
    slug: 'cardboard',
    name: 'Cardboard Box Index',
    dimension: 2,
    category: 'manufacturing',
    polarity: 'pro-cyclical',
  },
  'heavy-truck': {
    slug: 'heavy-truck',
    name: 'Heavy Truck & Freight Index',
    dimension: 2,
    category: 'manufacturing',
    polarity: 'pro-cyclical',
  },
  'electricity-pulse': {
    slug: 'electricity-pulse',
    name: 'US Industrial Electricity & AI Grid Load',
    dimension: 2,
    category: 'manufacturing',
    polarity: 'pro-cyclical',
  },
  skyscraper: {
    slug: 'skyscraper',
    name: 'Skyscraper & Commercial Construction Index',
    dimension: 2,
    category: 'manufacturing',
    polarity: 'pro-cyclical',
  },
  bigmac: {
    slug: 'bigmac',
    name: 'Big Mac Index',
    dimension: 3,
    category: 'commodities',
    polarity: 'fx-valuation',
  },
  'copper-gold': {
    slug: 'copper-gold',
    name: 'Copper-to-Gold Ratio',
    dimension: 3,
    category: 'commodities',
    polarity: 'pro-cyclical',
  },
  'gold-oil': {
    slug: 'gold-oil',
    name: 'Gold-to-Oil Ratio & Stagflation Radar',
    dimension: 3,
    category: 'commodities',
    polarity: 'two-sided-stress',
  },
  'breakfast-inflation': {
    slug: 'breakfast-inflation',
    name: 'US Egg & Coffee Inflation (Breakfast Index)',
    dimension: 3,
    category: 'commodities',
    polarity: 'counter-cyclical',
  },
  'quits-confidence': {
    slug: 'quits-confidence',
    name: 'JOLTS Quits vs. Layoffs Confidence Index',
    dimension: 4,
    category: 'labor-credit',
    polarity: 'pro-cyclical',
  },
  'vegas-credit': {
    slug: 'vegas-credit',
    name: 'US Credit Card Delinquency & Revolving Debt',
    dimension: 4,
    category: 'labor-credit',
    polarity: 'pro-cyclical',
  },
  'comfort-food': {
    slug: 'comfort-food',
    name: 'Global Cocoa Price & Chocolate Shrinkflation',
    dimension: 4,
    category: 'labor-credit',
    polarity: 'two-sided-stress',
  },
};

export const ALL_SLUGS = Object.keys(INDICATORS);

export const LEGAL_ATTRIBUTIONS = [
  'This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.',
  'Contains local price data adapted from The Economist Big Mac Index dataset (CC BY 4.0).',
  'Contains commodity benchmark data adapted from World Bank Commodity Price Data (The Pink Sheet, CC BY 4.0).',
  'Derived indices incorporate IMF Primary Commodity Price System series retrieved via FRED; IMF does not endorse this product.',
  'Corporate revenue fundamentals are parsed from public U.S. SEC EDGAR XBRL filings.',
];

export const DISCLAIMER =
  'For macroeconomic, statistical, and quantitative research purposes only. Does not constitute investment advice, securities recommendations, or regulated advisory services.';

export type ActorAction =
  | 'get_index_series'
  | 'list_catalog'
  | 'get_category_series'
  | 'get_regime_summary'
  | 'get_crisis_similarity'
  | 'get_batch_matrix';

export interface MacroActionInput {
  action?: ActorAction;
  slug?: string;
  category?: string;
  slugs?: string[];
  limit?: number;
  month?: string;
  asOf?: string;
  fromMonth?: string;
  toMonth?: string;
}
