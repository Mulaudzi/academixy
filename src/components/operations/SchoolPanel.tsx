import type { ReactNode } from 'react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';

export const field = 'w-full min-w-0 rounded-lg border bg-background px-3 py-2 text-sm text-foreground';
export const card = 'rounded-2xl border bg-card p-4 sm:p-6 space-y-4 min-w-0';
export const grid = 'grid gap-4 md:grid-cols-2';

export function SchoolPanel({title,subtitle,children}:{title:string;subtitle:string;children:ReactNode}) {
  const {user,currentSchoolId}=useAuth();
  return <DashboardLayout><div key={[user?.id,currentSchoolId,user?.role].join('-')} className="mx-auto max-w-6xl space-y-5 pb-24">
    <header><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{subtitle}</p></header>
    {children}
  </div></DashboardLayout>;
}
