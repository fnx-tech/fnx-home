// The learn pages' one script: the language switch, a Copy button on every code block, and dark mode. No library, no outside address.
const STORAGE_KEY = 'fnx-learn:language';
const LANGUAGES = ['en', 'ar'];
const WORDS = {
  en: { copy: 'Copy', copied: 'Copied' },
  ar: { copy: 'نسخ', copied: 'تم النسخ' },
};

function readStored() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStored(language) {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // storage blocked: the choice just is not remembered
  }
}

/** The link's `?lang`, else the last choice, else Arabic when the browser's first language is Arabic, else English. */
function openingLanguage() {
  const asked = new URLSearchParams(location.search).get('lang');
  if (LANGUAGES.includes(asked)) return asked;
  const stored = readStored();
  if (LANGUAGES.includes(stored)) return stored;
  const first = (navigator.languages?.[0] ?? navigator.language ?? '').toLowerCase();
  return first.startsWith('ar') ? 'ar' : 'en';
}

// Only the open language is in the document, so every id exists once; the other section waits in this template.
const shelf = document.querySelector('template[data-lang-template]');
const sections = [...document.querySelectorAll('section[data-lang]'), ...(shelf?.content.querySelectorAll('section[data-lang]') ?? [])];
const buttons = [...document.querySelectorAll('button[data-lang-button]')];
const status = document.getElementById('learn-status');

function show(language) {
  const next = sections.find((section) => section.dataset.lang === language);
  const current = sections.find((section) => section.isConnected);
  if (next && current && next !== current) {
    current.replaceWith(next);
    shelf?.content.append(current);
  }
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.langButton === language));
  const title = next?.dataset.title;
  if (title) document.title = title;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    document.body.append(field);
    field.select();
    document.execCommand('copy');
    field.remove();
  }
}

let clearStatus;

function addCopyButtons() {
  for (const section of sections) {
    const words = WORDS[section.dataset.lang];
    for (const block of section.querySelectorAll('pre.code')) {
      const wrapper = document.createElement('div');
      wrapper.className = 'code-block';
      block.before(wrapper);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'copy';
      button.textContent = words.copy;
      button.addEventListener('click', async () => {
        await copyText(block.textContent ?? '');
        status.textContent = words.copied;
        clearTimeout(clearStatus);
        clearStatus = setTimeout(() => {
          status.textContent = '';
        }, 2000);
      });
      wrapper.append(block, button);
    }
  }
}

function followColourScheme() {
  if (typeof matchMedia !== 'function') return;
  const query = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => document.documentElement.classList.toggle('dark', query.matches);
  apply();
  query.addEventListener?.('change', apply);
}

for (const button of buttons) {
  button.addEventListener('click', () => {
    writeStored(button.dataset.langButton);
    show(button.dataset.langButton);
  });
}

for (const bar of document.querySelectorAll('.switch')) bar.hidden = false;
addCopyButtons();
show(openingLanguage());
followColourScheme();
try {
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
} catch {
  // a hash that is not valid percent-encoding names no section
}
