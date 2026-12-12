import { buildApp } from './app.js';
import { loadServerConfig } from './config.js';

async function main(): Promise<void> {
  const config = loadServerConfig();
  const app = await buildApp({ config });
  await app.listen({ port: config.port, host: config.host });
  console.log(`CareSim AI lauscht auf ${config.host}:${config.port}.`);

  async function stop(): Promise<void> {
    try {
      await app.close();
    } catch {
      console.error('CareSim AI konnte nicht sauber beendet werden.');
      process.exitCode = 1;
    }
  }
  process.once('SIGINT', () => void stop());
  process.once('SIGTERM', () => void stop());
}

void main().catch(() => {
  console.error('CareSim AI konnte nicht starten. Bitte Port, ENV-Konfiguration und Sitzungsdatei prüfen.');
  process.exitCode = 1;
});
