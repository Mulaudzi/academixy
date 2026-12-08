import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, CircleHelp, Play } from 'lucide-react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { TutorialLibrary } from '@/components/help/TutorialLibrary';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';

const commonQuestions = [
  ['How do I sign in or recover my account?', 'Start from Academixy and continue with IEOSUIA. Use the password recovery link on the IEOSUIA sign-in form.'],
  ['Why can’t I see a page or record?', 'Check the school selected in the dashboard. Your school role and the records you are linked to determine what you can see.'],
  ['Where can I get help with the page I’m on?', 'Open Help for this page in the dashboard header. For selected fields, the question-mark icon gives a more specific hint.'],
];

export default function HelpCenter() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const jumpTo = (id: string) => document.getElementById(id)?.focus();
  return <DashboardLayout>
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-3xl font-bold">Help Center</h1>
        <p className="mt-1 text-muted-foreground">Find a walkthrough or get help with your account.</p>
      </header>
      <nav aria-label="Help Center shortcuts" className="grid gap-3 sm:grid-cols-3">
        <Button variant="outline" className="h-14 justify-start gap-2" onClick={() => jumpTo('help-guides')}><BookOpen className="h-4 w-4" />User Guides</Button>
        <Button variant="outline" className="h-14 justify-start gap-2" onClick={() => jumpTo('help-faqs')}><CircleHelp className="h-4 w-4" />FAQs</Button>
        <Button variant="outline" className="h-14 justify-start gap-2" onClick={() => navigate('/communications/onboarding')}><Play className="h-4 w-4" />Video Tutorials</Button>
      </nav>
      <section aria-labelledby="help-guides" className="space-y-4">
        <h2 id="help-guides" tabIndex={-1} className="font-display text-xl font-semibold">User Guides</h2>
        {user ? <TutorialLibrary /> : <Button asChild><Link to="/login">Sign in for school guides</Link></Button>}
      </section>
      <section className="space-y-3">
        <h2 id="help-faqs" tabIndex={-1} className="font-display text-xl font-semibold">Frequently Asked Questions</h2>
        {commonQuestions.map(([question, answer]) => <details key={question} className="rounded-lg border px-4 py-3">
          <summary className="cursor-pointer font-medium">{question}</summary>
          <p className="mt-2 text-sm text-muted-foreground">{answer}</p>
        </details>)}
        <Button variant="outline" asChild><a href="mailto:support@academixy.com">Email Academixy support</a></Button>
      </section>
    </div>
  </DashboardLayout>;
}
