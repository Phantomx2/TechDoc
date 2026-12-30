#!/bin/sh
set -e

# Make sure the appdata volume is writable by the unprivileged app user.
mkdir -p /data
if [ "$(id -u)" = "0" ]; then
  chown -R nextjs:nodejs /data
  exec runuser -u nextjs -- node server.js
fi

exec node server.js
