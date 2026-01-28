import React from 'react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function PageLoadingFallback({ title = 'Loading' }: { title?: string }) {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header skeleton */}
        <div>
          <Skeleton className="h-10 w-48 mb-2" />
          <Skeleton className="h-4 w-96" />
        </div>

        {/* Stats grid skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <Card key={i} className="border-border">
              <CardContent className="p-6 space-y-3">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-20" />
                <Skeleton className="h-3 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Content skeleton */}
        <Card className="border-border">
          <CardContent className="p-6 space-y-4">
            {[1, 2, 3, 4, 5].map(i => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}

export function TableLoadingFallback() {
  return (
    <div className="space-y-4">
      {/* Header skeleton */}
      <div>
        <Skeleton className="h-8 w-48" />
      </div>

      {/* Table rows skeleton */}
      <div className="border border-border rounded-lg overflow-hidden">
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} className="border-b border-border p-4 flex gap-4">
            <Skeleton className="h-8 w-12 flex-shrink-0" />
            <Skeleton className="h-8 flex-1" />
            <Skeleton className="h-8 w-24 flex-shrink-0" />
            <Skeleton className="h-8 w-20 flex-shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardLoadingFallback() {
  return (
    <Card className="border-border">
      <CardContent className="p-6 space-y-4">
        {[1, 2, 3].map(i => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-8 w-1/2" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function ModalLoadingFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-48" />
      {[1, 2, 3, 4].map(i => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}
