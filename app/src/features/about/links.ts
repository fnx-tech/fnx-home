import { TOOLS_SITE } from '../../platform/tools/config';
import { COMPANY_URL } from '../footer/FooterStrip';
import type { AboutWord } from './words';

/** The company's site, as the footer links it. */
export const COMPANY = COMPANY_URL;

/** The tools' public site. */
export const TOOLS = TOOLS_SITE;

export interface Repo {
  name: AboutWord;
  /** `owner/name` on GitHub. */
  slug: string;
  /** The SPDX id of the repo's licence (its LICENSE file). */
  licence: string;
}

/** Our public repos. */
export const REPOS: readonly Repo[] = [
  { name: 'about.code.home', slug: 'fnx-tech/fnx-home', licence: 'AGPL-3.0' },
  { name: 'about.code.tools', slug: 'fnx-tech/fnx-tools', licence: 'AGPL-3.0' },
  { name: 'about.code.widgets', slug: 'fnx-tech/fnx-home-widgets', licence: 'MIT' },
  { name: 'about.code.examples', slug: 'fnx-tech/fnx-home-widget-examples', licence: 'MIT' },
  { name: 'about.code.starter', slug: 'fnx-tech/fnx-home-widget-starter', licence: 'MIT' },
];

export const githubOf = (slug: string) => `https://github.com/${slug}`;

/** The starter guide under `/learn/`. */
export const STARTER_GUIDE = '/learn/first-widget/';

/** An address as a reader writes it: no scheme, no trailing slash. */
export const shortOf = (address: string) => address.replace(/^https?:\/\//, '').replace(/\/$/, '');
