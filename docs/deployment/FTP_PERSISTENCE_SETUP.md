# Private deployment configuration

Academixy deployment credentials must be stored only in the ignored
`config/ftp.local.json` file. Never place passwords, API tokens, database
credentials, private hosting paths, or live account identifiers in tracked
source, documentation, logs, screenshots, or release bundles.

## Local configuration

Copy the expected field structure from the deployment script documentation,
then populate `config/ftp.local.json` locally. Confirm that Git ignores it:

```powershell
git check-ignore -v config/ftp.local.json
```

The current deployment preflight requires authenticated TLS. Plain FTP is not
an accepted release transport. The preflight is read-only and stores a
sanitized receipt under `storage/deployments/`.

```powershell
python scripts/deployment-preflight.py --ftp-host academixy.com
```

## Release rules

- Use a staging hostname and staging document root for staging releases.
- Never point a staging release at the production database.
- Build from a clean, reviewed commit and create a hash manifest before upload.
- Exclude `.env` files, local configuration, test accounts, private uploads,
  database dumps, checkpoint evidence, logs, and deployment credentials.
- Preserve a server-side rollback copy before activation.
- Verify HTTPS, Apache rewrites, API health, private-storage denial, login,
  tenant isolation, and browser journeys after activation.
- Production release requires a separate explicit decision after staging passes.

If a credential was ever committed, rotate it at the provider. Removing it
from the latest source does not remove it from Git history.
