export type StripId = 'ai' | 'social' | 'study';

/** A built-in site: its slug (the words key is `card.favorites.site.<slug>`), its address and its shipped icon in public/favicons/. */
export interface BuiltInSite {
  slug: string;
  url: string;
  /** The file name written by scripts/fetch-favicons.mjs (see public/favicons/index.json). */
  file: string;
}

export const STRIP_IDS: readonly StripId[] = ['ai', 'social', 'study'];

export const STRIPS: Readonly<Record<StripId, readonly BuiltInSite[]>> = {
  ai: [
    { slug: 'chatgpt', url: 'https://chatgpt.com', file: 'chatgpt.com.ico' },
    { slug: 'gemini', url: 'https://gemini.google.com', file: 'gemini.google.com.png' },
    { slug: 'claude', url: 'https://claude.ai', file: 'claude.ai.ico' },
    { slug: 'perplexity', url: 'https://www.perplexity.ai', file: 'www.perplexity.ai.ico' },
    { slug: 'copilot', url: 'https://copilot.microsoft.com', file: 'copilot.microsoft.com.ico' },
    { slug: 'deepseek', url: 'https://chat.deepseek.com', file: 'chat.deepseek.com.ico' },
    { slug: 'grok', url: 'https://grok.com', file: 'grok.com.png' },
    { slug: 'lechat', url: 'https://chat.mistral.ai', file: 'chat.mistral.ai.ico' },
  ],
  social: [
    { slug: 'whatsapp', url: 'https://web.whatsapp.com', file: 'web.whatsapp.com.ico' },
    { slug: 'telegram', url: 'https://web.telegram.org', file: 'web.telegram.org.png' },
    { slug: 'instagram', url: 'https://instagram.com', file: 'instagram.com.webp' },
    { slug: 'facebook', url: 'https://facebook.com', file: 'facebook.com.ico' },
    { slug: 'youtube', url: 'https://youtube.com', file: 'youtube.com.ico' },
    { slug: 'x', url: 'https://x.com', file: 'x.com.png' },
    { slug: 'tiktok', url: 'https://tiktok.com', file: 'tiktok.com.png' },
    { slug: 'snapchat', url: 'https://snapchat.com', file: 'snapchat.com.ico' },
    { slug: 'linkedin', url: 'https://linkedin.com', file: 'linkedin.com.ico' },
    { slug: 'discord', url: 'https://discord.com', file: 'discord.com.ico' },
  ],
  study: [
    { slug: 'classroom', url: 'https://classroom.google.com', file: 'classroom.google.com.png' },
    { slug: 'scholar', url: 'https://scholar.google.com', file: 'scholar.google.com.ico' },
    { slug: 'wikipedia', url: 'https://wikipedia.org', file: 'wikipedia.org.ico' },
    { slug: 'khanacademy', url: 'https://khanacademy.org', file: 'khanacademy.org.ico' },
    { slug: 'coursera', url: 'https://coursera.org', file: 'coursera.org.ico' },
    { slug: 'edraak', url: 'https://edraak.org', file: 'edraak.org.ico' },
    { slug: 'researchgate', url: 'https://researchgate.net', file: 'researchgate.net.ico' },
  ],
};
