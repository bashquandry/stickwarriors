import { defineConfig, type Plugin } from 'vite';
import { attachRelay, type UpgradeSource } from './server/relay.ts';

/** Runs the match relay inside `npm run dev` and `npm run preview`, so online play needs no setup. */
function matchRelay(): Plugin {
  const attach = ({ httpServer }: { httpServer: unknown }): void => {
    if (httpServer) {
      attachRelay(httpServer as UpgradeSource);
    }
  };
  return { name: 'match-relay', configureServer: attach, configurePreviewServer: attach };
}

export default defineConfig({ plugins: [matchRelay()] });
