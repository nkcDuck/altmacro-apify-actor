import http, { IncomingMessage, ServerResponse } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ALL_SLUGS, MacroActionInput, PpeEventName } from './constants.js';
import { GatewayExecutionResult } from './gatewayClient.js';
import { createMacroMcpServer } from './mcpServer.js';

export interface StandbyServerOptions {
  port: number;
  executeAction: (input: MacroActionInput, callerUser?: string) => Promise<GatewayExecutionResult>;
  charge: (eventName: PpeEventName, count: number) => Promise<void>;
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve(undefined);
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

export function createStandbyHttpServer(options: StandbyServerOptions): http.Server {
  return http.createServer(async (req, res) => {
    const method = (req.method || 'GET').toUpperCase();
    const urlObj = new URL(req.url || '/', `http://localhost:${options.port}`);
    const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';

    // 1. Apify Standby readiness probe — instant 200 OK, zero billing
    if (pathname === '/' && req.headers['x-apify-container-server-readiness-probe']) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Readiness probe OK\n');
      return;
    }

    // 2. Service info / health endpoint
    if (method === 'GET' && (pathname === '/' || pathname === '/health')) {
      sendJson(res, 200, {
        success: true,
        service: 'altmacro-quant-indices',
        mode: 'standby-mcp',
        mcpPath: '/mcp',
        indicatorsTracked: ALL_SLUGS.length,
        tools: [
          'list_macro_indicators',
          'get_indicator_series',
          'get_category_series',
          'get_macro_regime_radar',
          'analyze_crisis_similarity',
        ],
      });
      return;
    }

    // 3. Stateless Streamable HTTP MCP endpoint
    if (pathname === '/mcp') {
      if (method !== 'POST') {
        sendJson(res, 405, {
          jsonrpc: '2.0',
          error: { code: -32000, message: 'Method not allowed. Use POST for stateless MCP requests.' },
          id: null,
        });
        return;
      }

      const callerUser =
        (typeof req.headers['x-apify-user-id'] === 'string' && req.headers['x-apify-user-id'].trim()) ||
        process.env.APIFY_USER_ID ||
        'apify-standby';

      let parsedBody: unknown;
      try {
        parsedBody = await readJsonBody(req);
      } catch {
        sendJson(res, 400, {
          jsonrpc: '2.0',
          error: { code: -32700, message: 'Invalid JSON request body.' },
          id: null,
        });
        return;
      }

      const server = createMacroMcpServer({
        executeAction: options.executeAction,
        charge: options.charge,
        callerUser,
      });
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });

      res.on('close', () => {
        void transport.close().catch(() => {});
        void server.close().catch(() => {});
      });

      try {
        await server.connect(transport);
        await transport.handleRequest(req, res, parsedBody);
      } catch (err) {
        if (!res.headersSent) {
          sendJson(res, 500, {
            jsonrpc: '2.0',
            error: {
              code: -32603,
              message: err instanceof Error ? err.message : 'Internal MCP server error',
            },
            id: null,
          });
        }
      }
      return;
    }

    sendJson(res, 404, { success: false, error: 'Not Found' });
  });
}
