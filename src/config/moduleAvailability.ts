export type OptionalModule = 'finance' | 'payroll' | 'messaging';

export const moduleAvailability: Readonly<Record<OptionalModule, boolean>> = Object.freeze({
  finance: import.meta.env.VITE_FINANCE_MODULE_ENABLED === 'true',
  payroll: import.meta.env.VITE_PAYROLL_MODULE_ENABLED === 'true',
  messaging: import.meta.env.VITE_MESSAGING_MODULE_ENABLED === 'true',
});

const modulePaths: Readonly<Record<OptionalModule, readonly string[]>> = {
  finance: ['/dashboard/finance', '/dashboard/fees', '/dashboard/invoices', '/dashboard/payments', '/dashboard/accounting'],
  payroll: ['/dashboard/payroll'],
  messaging: ['/communications', '/dashboard/notifications', '/dashboard/templates', '/dashboard/bulk-messaging', '/dashboard/notification-logs'],
};

export function optionalModuleForPath(pathname: string): OptionalModule | null {
  for (const [module, paths] of Object.entries(modulePaths) as [OptionalModule, readonly string[]][]) {
    if (paths.some(path => pathname === path || pathname.startsWith(`${path}/`))) return module;
  }
  return null;
}

export function isOptionalModulePathAvailable(pathname: string): boolean {
  const module = optionalModuleForPath(pathname);
  return module === null || moduleAvailability[module];
}
