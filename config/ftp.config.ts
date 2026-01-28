/**
 * FTP Configuration - Persistent Credentials
 * Available globally throughout the project
 */

export const FTP_CONFIG = {
  host: 'ftp.academixy.com',
  port: 21,
  username: 'sxndfomx',
  password: '5v8ahKxr7YD7au8eX8',
  remoteDir: '/public_html',
  timeout: 30000,
};

// Python/Node utilities for FTP operations
export const FTP_UTILS = {
  /**
   * Convert local path to remote path
   */
  toRemotePath: (localPath) => {
    return FTP_CONFIG.remoteDir + localPath.replace(/\\/g, '/');
  },

  /**
   * Deployment targets
   */
  deploymentPaths: {
    api: {
      controllers: '/api/controllers',
      routes: '/api/routes',
      middleware: '/api/middleware',
      services: '/api/services',
      config: '/api/config',
    },
    frontend: {
      assets: '/assets',
      index: '/index.html',
    },
  },
};

export default FTP_CONFIG;
