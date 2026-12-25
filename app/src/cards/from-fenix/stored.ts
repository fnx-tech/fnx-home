/** The device-store key and shape of the card's last answer (FT-C6): the announcements file as our server sent it. */
export const DATA_KEY = 'card.from-fenix.data';

/** The ids of the announcements the visitor has seen, a list of text. */
export const SEEN_KEY = 'card.from-fenix.seen';
export const SEEN_VERSION = 1;

/** The announcements are asked for again this long after the last try; the server's file changes rarely. */
export const REFRESH_MS = 60 * 60_000;
