import {useState} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {BookOpen,HelpCircle} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {helpForPath} from '@/lib/pageHelp';
import {tutorialsForRole} from '@/lib/tutorials';
import { tutorialStepPositions } from '@/lib/tutorialAccess';
import {useTutorial} from '@/contexts/tutorial-state';
import {useAuth} from '@/contexts/AuthContext';

export function PageHelpButton(){
 const[open,setOpen]=useState(false);const location=useLocation();const navigate=useNavigate();
 const{start}=useTutorial();const{currentViewRole,user}=useAuth();
 const help=helpForPath(location.pathname,currentViewRole,location.search);
 const tutorial=tutorialsForRole(currentViewRole,user?.school_type).find(item=>item.key===help.tutorialKey&&tutorialStepPositions(item,user).length);
 return <><Button variant="outline" size="sm" aria-label="Help for this page" className="gap-2" onClick={()=>setOpen(true)}><HelpCircle className="h-4 w-4"/><span className="hidden xl:inline">Help for this page</span></Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>{help.title}</DialogTitle><DialogDescription>{help.summary}</DialogDescription></DialogHeader><ol className="space-y-3">{help.steps.map((step,index)=><li key={step} className="flex gap-3 text-sm"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{index+1}</span><span>{step}</span></li>)}</ol><div className="flex flex-wrap justify-end gap-2">{tutorial&&<Button variant="outline" onClick={()=>{start(tutorial);setOpen(false);}}><BookOpen className="mr-2 h-4 w-4"/>Start related tutorial</Button>}<Button onClick={()=>{navigate('/help-center');setOpen(false);}}>Support</Button></div></DialogContent></Dialog></>;
}
