#!/usr/bin/env bash
# Starts the fnx-home live page. Ctrl+C stops it.
APP="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/app"
PORT="${FNX_DEV_PORT:-7801}"

if [ ! -d "$APP/node_modules" ]; then
  echo "Missing $APP/node_modules. Run 'npm install' there first." >&2
  exit 1
fi

echo "fnx-home dev page: http://127.0.0.1:$PORT/"
cd "$APP" || exit 1
exec npx vite --host 127.0.0.1 --port "$PORT" --strictPort
