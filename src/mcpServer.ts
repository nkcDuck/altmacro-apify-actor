import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  ALL_CATEGORIES,
  ALL_SLUGS,
  DISCLAIMER,
  LEGAL_ATTRIBUTIONS,
  MacroActionInput,
  PpeEventName,
} from './constants.js';
import { GatewayExecutionResult } from './gatewayClient.js';

export interface McpDeps {
  executeAction: (input: MacroActionInput, callerUser?: string) => Promise<GatewayExecutionResult>;
  charge: (eventName: PpeEventName, count: number) => Promise<void>;
  callerUser?: string;
}

const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected YYYY-MM format')
  .optional();

function formatToolResult(result: GatewayExecutionResult) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(
          {
            ...result.payload,
            billing: {
              event: result.charge.eventName,
              count: result.charge.count,
            },
            attributions: LEGAL_ATTRIBUTIONS,
            disclaimer: DISCLAIMER,
          },
          null,
          2
        ),
      },
    ],
  };
}

export function createMacroMcpServer(deps: McpDeps): McpServer {
  const server = new McpServer({
    name: 'altmacro-quant-indices',
    version: '1.0.0',
  });

  async function runAndCharge(input: MacroActionInput) {
    // Charge strictly AFTER upstream call returns 200 OK
    const result = await deps.executeAction(input, deps.callerUser);
    await deps.charge(result.charge.eventName, result.charge.count);
    return formatToolResult(result);
  }

  server.tool(
    'list_macro_indicators',
    'List all 15 alternative macroeconomic indicators (or filter by category: consumer, manufacturing, commodities, labor-credit) with official upstream FRED/SEC/CC-BY-4.0 sources and licensing metadata.',
    {
      category: z.enum(['all', ...ALL_CATEGORIES]).optional().describe('Optional category filter.'),
    },
    async ({ category }) => runAndCharge({ action: 'list_catalog', category })
  );

  server.tool(
    'get_indicator_series',
    'Retrieve standardized 0-100 scores, Z-Scores, signals, trends, and derived ratios for one alternative macro indicator (1-120 months, with optional exact month, point-in-time asOf, or fromMonth/toMonth filters).',
    {
      slug: z
        .enum(ALL_SLUGS as [string, ...string[]])
        .describe('Indicator slug (e.g. cardboard, lipstick, bigmac, copper-gold, vegas-credit).'),
      limit: z.number().int().min(1).max(120).default(12).describe('Number of observations (1-120).'),
      month: monthSchema.describe('Exact calendar month match (YYYY-MM).'),
      as_of: monthSchema.describe('Point-in-time snapshot <= YYYY-MM.'),
      from_month: monthSchema.describe('Inclusive lower bound YYYY-MM.'),
      to_month: monthSchema.describe('Inclusive upper bound YYYY-MM.'),
    },
    async ({ slug, limit, month, as_of, from_month, to_month }) =>
      runAndCharge({
        action: 'get_index_series',
        slug,
        limit,
        month,
        asOf: as_of,
        fromMonth: from_month,
        toMonth: to_month,
      })
  );

  server.tool(
    'get_category_series',
    'Fetch sanitized time series for all 3-4 indicators inside one macroeconomic category (consumer, manufacturing, commodities, or labor-credit).',
    {
      category: z.enum(ALL_CATEGORIES).describe('Macroeconomic category slug.'),
      limit: z.number().int().min(1).max(24).default(6).describe('Observations per indicator (1-24).'),
      month: monthSchema.describe('Exact calendar month match (YYYY-MM).'),
      as_of: monthSchema.describe('Point-in-time snapshot <= YYYY-MM.'),
      from_month: monthSchema.describe('Inclusive lower bound YYYY-MM.'),
      to_month: monthSchema.describe('Inclusive upper bound YYYY-MM.'),
    },
    async ({ category, limit, month, as_of, from_month, to_month }) =>
      runAndCharge({
        action: 'get_category_series',
        category,
        limit,
        month,
        asOf: as_of,
        fromMonth: from_month,
        toMonth: to_month,
      })
  );

  server.tool(
    'get_macro_regime_radar',
    'Aggregate readings across all 4 macroeconomic dimensions (or a filtered category) to classify the macro regime (Expansion, Balanced, Late-Cycle Inflation, Stagflation Stress, Defensive Contraction) plus Big Mac PPP summary.',
    {
      category: z.enum(['all', ...ALL_CATEGORIES]).optional().describe('Optional category filter.'),
      month: monthSchema.describe('Exact calendar month snapshot (YYYY-MM).'),
      as_of: monthSchema.describe('Point-in-time snapshot <= YYYY-MM.'),
    },
    async ({ category, month, as_of }) =>
      runAndCharge({
        action: 'get_regime_summary',
        category,
        month,
        asOf: as_of,
      })
  );

  server.tool(
    'analyze_crisis_similarity',
    'Compute cosine similarity and top Z-Score alignment drivers comparing the live 14-indicator vector against the 2001 Dot-Com, 2008 GFC, 2020 COVID-19, and 2022 Inflation & Tightening crises.',
    {
      month: monthSchema.describe('Optional exact historical backtest month (YYYY-MM).'),
      as_of: monthSchema.describe('Optional point-in-time historical backtest <= YYYY-MM.'),
    },
    async ({ month, as_of }) =>
      runAndCharge({
        action: 'get_crisis_similarity',
        month,
        asOf: as_of,
      })
  );

  return server;
}
