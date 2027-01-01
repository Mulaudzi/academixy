import { GuidedHelp } from '@/components/help/GuidedHelp'
import {canAct,canOpen} from '@/config/navigationAccess'
import { Link } from 'react-router-dom';
import { BookOpen, CircleHelp } from 'lucide-react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { TutorialLibrary } from '@/components/help/TutorialLibrary';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';

const commonQuestions = [
  ['How do I finish my setup?', 'Open your dashboard and expand Your setup. Use each link to review the task, then tick the personal steps here on this browser. School essentials update from saved records when you return.'],
  ['Who can change my permissions?', 'The school owner manages permissions. In Administration, open Roles & permissions to review custom roles if available. Organisation & access shows reporting lines and delegated responsibilities.'],
  ['Where are downloads?', 'Open Learner reports or Work reports if available. Choose a report and check the preview. PDF is for printing and Excel is for analysis. Results appear after release.'],
  ['How do I sign in or recover my account?', 'Start from Academixy and continue with IEOSUIA. Use the password recovery link on the IEOSUIA sign-in form.'],
  ['Why can’t I see a page or record?', 'Check the school selected in the dashboard. Your school role and the records you are linked to determine what you can see.'],
  ['Where can I get help with the page I’m on?', 'Open Help for this page in the dashboard header. For selected fields, the question-mark icon gives a more specific hint.'],
];

export default function HelpCenter() {
  const { user } = useAuth();
  function jumpTo(id:string){
    const target=document.getElementById(id)
    const details=target?.closest('details')
    if(details)details.open=true
    target?.focus()
  }
  return <DashboardLayout>
    <div className="mx-auto max-w-4xl space-y-6 py-4">
      <GuidedHelp/>
      <nav aria-label="Support shortcuts" className="grid gap-3 sm:grid-cols-2">
        <Button variant="outline" className="h-14 justify-start gap-2" data-guide="library" onClick={() => jumpTo('help-guides')}><BookOpen className="h-4 w-4" />User Guides</Button>
        <Button variant="outline" className="h-14 justify-start gap-2" data-guide="faq" onClick={() => jumpTo('help-faqs')}><CircleHelp className="h-4 w-4" />FAQs</Button>
      </nav>
      <details className="space-y-4"><summary className="cursor-pointer font-semibold">Browse all guides</summary>
        <h2 id="help-guides" tabIndex={-1} className="font-display text-xl font-semibold">User Guides</h2>
        {user ? <TutorialLibrary /> : <Button asChild><Link to="/login">Sign in for school guides</Link></Button>}
      </details>
      <details className="space-y-3"><summary className="cursor-pointer font-semibold">Common questions</summary>
        <h2 id="help-faqs" tabIndex={-1} className="font-display text-xl font-semibold">Frequently Asked Questions</h2>
        {commonQuestions.map(([question, answer]) => <details key={question} className="rounded-lg border px-4 py-3">
          <summary className="cursor-pointer font-medium">{question}</summary>
          <p className="mt-2 text-sm text-muted-foreground">{answer}</p>
        </details>)}
      </details>
      <footer className="flex flex-wrap gap-3">
        {canOpen(user,'/dashboard/school-inbox')&&canAct(user,'chat:send')&&<Button asChild><Link to="/dashboard/school-inbox#chat">Message my school</Link></Button>}
        <Button variant="outline" asChild><a data-guide="email" href="mailto:support@academixy.com">Email Academixy</a></Button>
        <Button variant="outline" asChild><a data-guide="phone" href="tel:+27799282775">079 928 2775</a></Button>
      </footer>
    </div>
  </DashboardLayout>;
}
