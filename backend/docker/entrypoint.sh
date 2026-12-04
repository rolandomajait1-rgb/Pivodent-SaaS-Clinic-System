#!/usr/bin/env bash
set -e

PORT="${PORT:-10000}"

# Configure Apache to listen on Render's assigned $PORT (idempotent across container restarts)
sed -i -E "s/Listen [0-9]+/Listen ${PORT}/g" /etc/apache2/ports.conf
sed -i -E "s/:[0-9]+>/:${PORT}>/g" /etc/apache2/sites-available/000-default.conf

# Ensure SQLite file exists if using sqlite
if [ "${DB_CONNECTION}" = "sqlite" ] && [ -n "${DB_DATABASE}" ]; then
    mkdir -p "$(dirname "${DB_DATABASE}")"
    touch "${DB_DATABASE}"
    chown www-data:www-data "${DB_DATABASE}"
fi

# Cache Laravel config, routes, and views for production performance
php artisan config:cache
php artisan route:cache
php artisan view:cache

# Create public storage symlink if not already present
php artisan storage:link || true

# Run pending database migrations safely
php artisan migrate --force

# Idempotently bootstrap default plans & initial superadmin (if env vars are set and none exists)
php artisan db:seed --class=ProductionBootstrapSeeder --force

# Fix permissions after artisan commands
chown -R www-data:www-data storage bootstrap/cache

exec apache2-foreground
