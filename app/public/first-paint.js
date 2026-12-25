// Runs before the app's script: puts `dark` on <html> from the saved colour mode (the same rule as looks/mode/modePreferences.ts)
// and marks the start page, so the sky colour and the header plates in index.html match what the app draws next.
(function () {
  var root = document.documentElement;
  var dark = false;
  try {
    dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var raw = window.localStorage.getItem('fnx:look.mode');
    var saved = raw ? JSON.parse(raw) : null;
    var mode = saved && saved.v === 2 ? saved.d : null;
    if (mode && mode.mode === 'manual') {
      dark = mode.manual === 'dark';
    } else if (mode && mode.mode === 'schedule') {
      var minutes = function (time) {
        return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
      };
      var now = new Date();
      var minute = now.getHours() * 60 + now.getMinutes();
      var from = minutes(mode.darkAt);
      var to = minutes(mode.lightAt);
      dark = from === to ? false : from < to ? minute >= from && minute < to : minute >= from || minute < to;
    }
  } catch (error) {
    // Blocked storage or an unreadable value: the computer's own choice stands.
  }
  if (dark) root.classList.add('dark');
  if (window.location.pathname === '/') root.classList.add('first-home');
})();
