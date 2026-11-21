#!/bin/sh
set -eu
# Test-only configuration. Host .env files are excluded from the image context.
test "${ACADEMIXY_CHECKPOINT:-}" = 'isolated-synthetic-v1'
test "${DB_NAME:-}" = 'academixy_local_checkpoint'
case "${DB_USERNAME:-}" in academixy_checkpoint_runtime|academixy_checkpoint_migrator) ;; *) exit 70 ;; esac
test -f /run/secrets/runtime_db_password
test -f /run/secrets/jwt_secret
case "$DB_USERNAME" in
  academixy_checkpoint_runtime) password_file=/run/secrets/runtime_db_password ;;
  *) password_file=/run/secrets/migration_db_password ;;
esac
test -f "$password_file"
umask 027
mkdir -p "$ACADEMIXY_ROOT/api" /runtime/mail /runtime/rate-limit /private/uploads
{
  printf 'APP_ENV=local\nAPP_URL=http://127.0.0.1:8095\nDB_HOST=127.0.0.1\nDB_PORT=3306\nDB_NAME=academixy_local_checkpoint\n'
  printf 'DB_USERNAME=%s\nDB_PASSWORD=%s\nJWT_SECRET=%s\n' "$DB_USERNAME" "$(cat "$password_file")" "$(cat /run/secrets/jwt_secret)"
  printf 'MAIL_TRANSPORT=log\nSMTP_FROM_EMAIL=noreply@academixy.local.test\nPRIVATE_UPLOAD_PATH=/private/uploads\n'
} > "$ACADEMIXY_ROOT/api/.env.local"
if id www-data >/dev/null 2>&1; then
  chown root:www-data "$ACADEMIXY_ROOT/api/.env.local"
  chmod 640 "$ACADEMIXY_ROOT/api/.env.local"
  chown www-data:www-data /runtime/mail /runtime/rate-limit /private/uploads
fi
exec "$@"
