/** What the relay server in /server and the game say to each other. Shared by both. */

export const RELAY_PATH = '/match';
export const CODE_LENGTH = 4;
/** No letters or digits that are easy to mix up when read aloud or handwritten. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';

/** 0 is the player who made the match and starts on the left, 1 is the one who joined. */
export type Side = 0 | 1;

/** The first message on a connection. Everything after pairing goes to the other player as is. */
export type RelayRequest = { t: 'host' } | { t: 'join'; code: string };

export type RelayReply =
  | { t: 'code'; code: string }
  | { t: 'paired'; side: Side }
  | { t: 'refused'; reason: 'no_match' | 'busy' }
  | { t: 'left' };
