import {Play,Lightbulb,BookOpen,AlertCircle} from 'lucide-react';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import {Card,CardContent} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {PageErrorBoundary} from '@/components/errors/PageErrorBoundary';
import {tutorialsForRole} from '@/lib/tutorials';
import {useTutorial} from '@/contexts/tutorial-state';
import {useAuth} from '@/contexts/AuthContext';
import {TutorialVideoPlayer} from '@/components/help/TutorialVideoPlayer';

const hints=[
 {title:'Organise contacts',content:'Use separate groups for parents, learners and staff so recipients remain clear.',type:'tip'},
 {title:'Review before sending',content:'Test a campaign with a small authorised group before wider delivery.',type:'warning'},
 {title:'Tutorials resume everywhere',content:'Tutorial progress is saved to your account so it can continue in another browser or device.',type:'info'},
];

export default function Onboarding(){
 const{start}=useTutorial();
 const{currentViewRole,user}=useAuth(),visibleTutorials=tutorialsForRole(currentViewRole,user?.school_type);
 return <PageErrorBoundary pageName="Onboarding"><DashboardLayout><div className="space-y-8"><div><h1 className="font-display text-3xl font-bold">Learning Center</h1><p className="text-muted-foreground mt-1">Follow role- and school-aware guides without losing your place when an action opens another page.</p></div><section><h2 className="font-display text-2xl font-bold mb-6">Available tutorials</h2><div className="grid grid-cols-1 gap-6 lg:grid-cols-2">{visibleTutorials.map(tutorial=><Card key={tutorial.id}><CardContent className="space-y-4 p-6"><div className="flex gap-3"><div className="text-4xl">{tutorial.icon}</div><div><h3 className="text-lg font-semibold">{tutorial.title}</h3><p className="text-sm text-muted-foreground">{tutorial.description}</p></div></div>{tutorial.videoSlides&&<TutorialVideoPlayer title={tutorial.title} slides={tutorial.videoSlides}/>}<div className="flex items-center justify-between"><span className="text-sm text-muted-foreground">{tutorial.duration}</span><Button size="sm" onClick={()=>start(tutorial)}><Play className="mr-2 h-4 w-4"/>Start interactive guide</Button></div></CardContent></Card>)}</div></section><section><h2 className="font-display text-2xl font-bold mb-6">Helpful hints</h2><div className="space-y-3">{hints.map(hint=><div key={hint.title} className="flex gap-3 rounded-lg border p-4">{hint.type==='tip'?<Lightbulb/>:hint.type==='warning'?<AlertCircle/>:<BookOpen/>}<div><h3 className="font-semibold">{hint.title}</h3><p className="text-sm text-muted-foreground">{hint.content}</p></div></div>)}</div></section></div></DashboardLayout></PageErrorBoundary>;
}
