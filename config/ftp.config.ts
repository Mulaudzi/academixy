/**
 * Deprecated compatibility metadata only.
 *
 * Deployment credentials belong in the ignored config/ftp.local.json file.
 * Never commit usernames, passwords, API tokens, or hosting paths here.
 */
export const FTP_CONFIG = {
  host: "",
  port: 21,
  username: "",
  password: "",
  remoteDir: "",
  timeout: 30000,
};

export const FTP_UTILS = {
  toRemotePath: (localPath: string) => FTP_CONFIG.remoteDir + localPath.replace(/\\/g, "/"),
  deploymentPaths: {
    api: {
      controllers: "/api/controllers",
      routes: "/api/routes",
      middleware: "/api/middleware",
      services: "/api/services",
      config: "/api/config",
    },
    frontend: { assets: "/assets", index: "/index.html" },
  },
};

export default FTP_CONFIG;
