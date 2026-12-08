export type OptionalModule = 'finance' | 'payroll' | 'messaging';

export const moduleAvailability: Readonly<Record<OptionalModule, boolean>> = Object.freeze({
  finance: import.meta.env.VITE_FINANCE_MODULE_ENABLED === 'true',
  payroll: import.meta.env.VITE_PAYROLL_MODULE_ENABLED === 'true',
  messaging: import.meta.env.VITE_MESSAGING_MODULE_ENABLED === 'true',
});

const modulePaths: Readonly<Record<OptionalModule, readonly string[]>> = {
  finance: ['/dashboard/finance', '/dashboard/fees', '/dashboard/invoices', '/dashboard/payments', '/dashboard/accounting'],
  payroll: ['/dashboard/payroll'],
  // Contacts, templates, campaign drafts, internal notifications and the bulk
  // composer remain useful without a delivery provider. Only credit settlement
  // is unavailable while external messaging is disabled.
  messaging: ['/communications/credits'],
};

export function optionalModuleForPath(pathname: string): OptionalModule | null {
  for (const [module, paths] of Object.entries(modulePaths) as [OptionalModule, readonly string[]][]) {
    if (paths.some(path => pathname === path || pathname.startsWith(`${path}/`))) return module;
  }
  return null;
}

export function isOptionalModulePathAvailable(pathname: string, financePilot = false): boolean {
  if (financePilot && ['/dashboard/invoices', '/dashboard/payments'].includes(pathname)) return true;
  const module = optionalModuleForPath(pathname);
  return module === null || moduleAvailability[module];
}
