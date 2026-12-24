import { RELAY_PATH } from './relayProtocol';

export interface RelayOptions {
  /** Address of a hosted relay. It wins over a relay beside the page. */
  hosted: string | undefined;
  /** An installed app carries its own page, so no relay can run beside it. */
  isInstalledApp: boolean;
}

/** Where to look for the match relay, or null if there is nowhere to look. */
export function relayUrl(pageUrl: string, { hosted, isInstalledApp }: RelayOptions): string | null {
  if (hosted) {
    return hosted;
  }
  if (isInstalledApp) {
    return null;
  }
  const url = new URL(RELAY_PATH, pageUrl);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.href;
}
