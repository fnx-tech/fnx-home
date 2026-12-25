/** The device-store key of the card's last answer (FT-C6). The shape and version are the endpoint's (`contracts/server.md`). */
export const DATA_KEY = 'card.prices.data';

/** The prices are asked for again this long after the last try; the server publishes about every 15 minutes. */
export const REFRESH_MS = 15 * 60_000;
