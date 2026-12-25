/** The answer shapes of our server (`contracts/server.md`). Each endpoint's answer carries its own `version`. */

export interface PriceSource {
  name: string;
  url: string;
}

/** One point of a graph: the time in milliseconds since the epoch and the value. */
export interface PricePoint {
  t: number;
  v: number;
}

export interface Coin {
  id: string;
  symbol: string;
  name: string;
  /** The price in US dollars. */
  usd: number;
  /** The change over 24 hours, in percent. */
  change24h: number;
}

export interface Prices {
  version: 1;
  /** When the server last published, an ISO time. */
  updatedAt: string;
  /** Absent when the server has no dollar price. `postedAt` is when the channel post it came from was posted, an ISO time. */
  dollar?: { iqdPer100: number; change24h: number; sources: PriceSource[]; postedAt?: string };
  /** Gold per mithqal in Iraqi dinars. Absent when the server has no gold price; each karat and the change may be absent alone. */
  gold?: { k21?: number; k18?: number; change24h?: number; sources: PriceSource[]; postedAt?: string };
  /** The top three coins by market value, no stablecoins. */
  coins: Coin[];
  /** 30 days of points: the dollar, and each coin by its id. */
  history: { dollar: PricePoint[]; coins: Record<string, PricePoint[]> };
  coinSource: PriceSource;
}

export interface Visitor {
  version: 1;
  ip: string;
  ipVersion: 4 | 6;
  /** The two-letter country code. */
  country?: string;
  city?: string;
  provider?: string;
  /** A few request headers, as the server saw them. */
  headers: { name: string; value: string }[];
  /** The credit the place and provider data requires. */
  credit: string;
}

export interface PageInfo {
  version: 1;
  /** The address that was asked about. */
  url: string;
  title?: string;
  /** The address of the page's icon. */
  icon?: string;
}

/** A text per language; English is always there. */
export type Localized = { en: string } & Record<string, string>;

export interface Announcement {
  id: string;
  /** "YYYY-MM-DD". */
  date: string;
  title: Localized;
  body: Localized;
  link?: string;
  /** "YYYY-MM-DD": the item is hidden after it. */
  endDate?: string;
  pinned?: boolean;
}

export interface Announcements {
  version: 1;
  items: Announcement[];
}

/** One counted event; `name` and `from` come from the lists in `contracts/server.md`. */
export interface UsageEvent {
  event: 'tool-opened' | 'widget-added' | 'widget-removed' | 'home-opened' | 'language' | 'extension-installed';
  name?: string;
  from?: string;
}

/** The body of `POST /usage`. */
export interface UsageRequest {
  version: 1;
  /** 16 hexadecimal characters. */
  visitor: string;
  events: UsageEvent[];
}

export interface Ok {
  version: 1;
  ok: true;
}

export interface BackupCodeSent {
  version: 1;
  ok: true;
  expiresInSeconds: number;
}

export interface BackupSession {
  version: 1;
  token: string;
  /** An ISO time. */
  expiresAt: string;
  quotaBytes: number;
  usedBytes: number;
}

export interface SnapshotInfo {
  id: string;
  /** An ISO time. */
  createdAt: string;
  bytes: number;
}

export interface SnapshotList {
  version: 1;
  snapshots: SnapshotInfo[];
  usedBytes: number;
  quotaBytes: number;
}

export interface SnapshotSaved {
  version: 1;
  snapshot: SnapshotInfo;
  usedBytes: number;
}

/** A downloaded snapshot: the export file the app made (`platform/store/snapshot.ts`), kept as it was. */
export interface SnapshotFile {
  version: 1;
  snapshot: Record<string, unknown>;
}
