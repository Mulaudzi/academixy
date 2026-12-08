import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { PageErrorBoundary } from '@/components/errors/PageErrorBoundary';
import { TutorialLibrary } from '@/components/help/TutorialLibrary';

export default function Onboarding() {
  return <PageErrorBoundary pageName="Learning Center">
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold">Learning Center</h1>
          <p className="mt-1 text-muted-foreground">Explore the workflows available to your role. Guides stay open as you move between pages.</p>
        </div>
        <TutorialLibrary />
      </div>
    </DashboardLayout>
  </PageErrorBoundary>;
}
