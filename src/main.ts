import { Actor } from 'apify';
import { DISCLAIMER, LEGAL_ATTRIBUTIONS, MacroActionInput, PpeEventName } from './constants.js';
import { createGatewayClient } from './gatewayClient.js';
import { createStandbyHttpServer } from './standbyServer.js';

async function safeCharge(eventName: PpeEventName, count: number): Promise<void> {
  if (!Actor.isAtHome()) {
    return;
  }
  await Actor.charge({ eventName, count });
}

await Actor.init();

const gateway = createGatewayClient();
const isStandby =
  process.env.APIFY_META_ORIGIN === 'STANDBY' || process.env.ALTMACRO_FORCE_STANDBY === '1';

if (isStandby) {
  const port = Number(process.env.ACTOR_WEB_SERVER_PORT || process.env.APIFY_CONTAINER_PORT || 4321);
  const server = createStandbyHttpServer({
    port,
    executeAction: gateway.executeAction,
    charge: safeCharge,
  });

  await new Promise<void>((resolve) => {
    server.listen(port, '0.0.0.0', () => {
      console.log(`AltMacro Standby MCP Server listening on port ${port} (/mcp)`);
      resolve();
    });
  });

  const shutdown = async () => {
    server.close();
    await Actor.exit();
  };
  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
} else {
  // apify-actor-start is a platform-managed synthetic event charged automatically by Apify on Standard Run start.
  const rawInput = (await Actor.getInput<MacroActionInput>()) ?? {};
  const input: MacroActionInput = {
    action: rawInput.action ?? 'get_index_series',
    slug: rawInput.slug ?? 'cardboard',
    category: rawInput.category,
    slugs: rawInput.slugs,
    limit: rawInput.limit ?? 6,
    month: rawInput.month,
    asOf: rawInput.asOf,
    fromMonth: rawInput.fromMonth,
    toMonth: rawInput.toMonth,
  };

  const result = await gateway.executeAction(input, process.env.APIFY_USER_ID);
  await Actor.pushData(result.datasetRows);
  await Actor.setValue('OUTPUT', {
    ...result.payload,
    billing: result.charge,
    attributions: LEGAL_ATTRIBUTIONS,
    disclaimer: DISCLAIMER,
  });

  // Charge strictly AFTER upstream call succeeded and data was persisted
  await safeCharge(result.charge.eventName, result.charge.count);
  await Actor.exit(`Completed ${result.action} (${result.datasetRows.length} rows).`);
}
