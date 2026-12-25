/**
 * The device-store key of the card's last answer (FT-C6): the visitor's address and place as our server last showed them
 * back, kept on this device only so the card has something to show when the server is down. The shape and version are
 * the endpoint's (`contracts/server.md`). Nothing else is written.
 */
export const DATA_KEY = 'card.internet-view.data';

/** The address is asked for again this long after the last try (a network change can change it). */
export const REFRESH_MS = 30 * 60_000;
