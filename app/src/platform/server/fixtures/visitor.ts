import type { Visitor } from '../types';

export const visitorFixture: Visitor = {
  version: 1,
  ip: '203.0.113.7',
  ipVersion: 4,
  country: 'IQ',
  city: 'Baghdad',
  provider: 'Example Telecom',
  headers: [
    { name: 'User-Agent', value: 'Mozilla/5.0 (example)' },
    { name: 'Accept-Language', value: 'ar,en;q=0.8' },
  ],
  credit: 'IP geolocation by DB-IP',
};

/** The same visitor over IPv6. */
export const visitorFixtureV6: Visitor = { ...visitorFixture, ip: '2001:db8::7', ipVersion: 6 };
