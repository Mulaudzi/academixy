import {Play,Lightbulb,BookOpen,AlertCircle} from 'lucide-react';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import {Card,CardContent} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {PageErrorBoundary} from '@/components/errors/PageErrorBoundary';
import {tutorialsForRole} from '@/lib/tutorials';
import {useTutorial} from '@/contexts/tutorial-state';
import {useAuth} from '@/contexts/AuthContext';

const hints=[
 {title:'Organise contacts',content:'Use separate groups for parents, learners and staff so recipients remain clear.',type:'tip'},
 {title:'Review before sending',content:'Test a campaign with a small authorised group before wider delivery.',type:'warning'},
 {title:'Tutorials resume',content:'Tutorial progress remains available as you navigate and after a refresh in this browser tab.',type:'info'},
];

export default function Onboarding(){
 const{start}=useTutorial();
 const{currentViewRole}=useAuth(),visibleTutorials=tutorialsForRole(currentViewRole);
 return <PageErrorBoundary pageName="Onboarding"><DashboardLayout><div className="space-y-6"><div><h1 className="font-display text-3xl font-bold">Learning Center</h1><p className="text-muted-foreground mt-1">Follow interactive guides available to your current role without losing your place when an action opens another page.</p></div><section><h2 className="font-display text-2xl font-bold mb-6">Available Tutorials</h2><div className="grid grid-cols-1 md:grid-cols-2 gap-6">{visibleTutorials.map(tutorial=><Card key={tutorial.id}><CardContent className="p-6"><div className="text-4xl mb-4">{tutorial.icon}</div><h3 className="text-lg font-semibold mb-2">{tutorial.title}</h3><p className="text-muted-foreground mb-4">{tutorial.description}</p><div className="flex items-center justify-between"><span className="text-sm text-muted-foreground">{tutorial.duration}</span><Button size="sm" onClick={()=>start(tutorial)}><Play className="mr-2 h-4 w-4"/>Start</Button></div></CardContent></Card>)}</div></section><section><h2 className="font-display text-2xl font-bold mb-6">Helpful Hints</h2><div className="space-y-3">{hints.map(hint=><div key={hint.title} className="flex gap-3 rounded-lg border p-4">{hint.type==='tip'?<Lightbulb/>:hint.type==='warning'?<AlertCircle/>:<BookOpen/>}<div><h3 className="font-semibold">{hint.title}</h3><p className="text-sm text-muted-foreground">{hint.content}</p></div></div>)}</div></section></div></DashboardLayout></PageErrorBoundary>;
}
