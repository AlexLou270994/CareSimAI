import { buildApp } from './app.js';
import { loadServerConfig } from './config.js';

async function main(): Promise<void> {
  const config = loadServerConfig();
  const app = await buildApp({ config });

  try {
    await app.listen({ port: config.port, host: config.host });
    console.log(
      `CareSim AI Server läuft auf http://${config.host}:${config.port} (Live-Modell: ${config.liveModel})`
    );
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

void main();
