export const STAGING_HOST_GUARD = `# Staging package host boundary: keep this before every other rule.\nSetEnvIfNoCase Host "^staging\\.academixy\\.com$" ACADEMIXY_STAGING_HOST=1\n<RequireAll>\n    Require all granted\n    Require env ACADEMIXY_STAGING_HOST\n</RequireAll>\n\n`;

export function guardStagingHtaccess(current, { api = false } = {}) {
  if (current.includes("ACADEMIXY_STAGING_HOST")) throw new Error("Duplicate staging host guard");
  if (api) {
    const unconditionalMethodGrant = /<Limit GET POST PUT DELETE PATCH OPTIONS>\r?\n\s+Require all granted\r?\n<\/Limit>\r?\n?/g;
    const matches = [...current.matchAll(unconditionalMethodGrant)];
    if (matches.length !== 1) throw new Error("Expected one API method grant to remove from the staging artifact");
    current = current.replace(unconditionalMethodGrant, "");
  }
  const guarded = STAGING_HOST_GUARD + current;
  if (!guarded.startsWith(STAGING_HOST_GUARD) || (api && /<Limit[\s>]/i.test(guarded))) {
    throw new Error("Staging host guard composition failed");
  }
  return guarded;
}
