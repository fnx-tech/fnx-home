// A browser lets only an extension page ask for a permission, and only from a click. This page is that click.
const api = globalThis.browser ?? globalThis.chrome;
const language = api.i18n.getUILanguage();
for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = api.i18n.getMessage(element.dataset.i18n);
document.documentElement.lang = language;
document.documentElement.dir = ['ar', 'he', 'fa', 'ur'].includes(language.split('-')[0]) ? 'rtl' : 'ltr';

document.getElementById('allow').addEventListener('click', async () => {
  const yes = await api.permissions.request({ permissions: ['bookmarks'] });
  if (yes) {
    document.getElementById('done').hidden = false;
    setTimeout(() => window.close(), 1200);
  }
});
