import { canOpen } from '@/config/navigationAccess';
import {useCallback,useEffect,useMemo,useState,type ReactNode} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {BookOpen,ChevronLeft,ChevronRight,X} from 'lucide-react';
import {tutorialById,tutorials,tutorialsForRole,type Tutorial} from '@/lib/tutorials';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {TutorialContext,type TutorialState} from '@/contexts/tutorial-state';
import {useAuth} from '@/contexts/AuthContext';
import { tutorialStepPositions } from '@/lib/tutorialAccess';
import { TutorialHighlight, tutorialTarget } from '@/components/help/TutorialHighlight';
import api from '@/lib/api';

const storageKey = 'academixy_active_tutorial_v2';

function restored(): TutorialState {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    const tutorial = value && Number.isInteger(value.tutorialId) && tutorials.find(item => item.id === value.tutorialId);
    if (tutorial && Number.isInteger(value.step) && value.step >= 0 && value.step < tutorial.steps.length
        && Number.isInteger(value.userId) && Number.isInteger(value.schoolId) && tutorial.roles.includes(value.role)) return value;
  } catch { /* Ignore malformed or unavailable session storage. */ }
  return null;
}

export function TutorialProvider({children}: {children: ReactNode}) {
  const navigate = useNavigate();
  const location = useLocation();
  const {user,currentViewRole,currentSchoolId,isLoading} = useAuth();
  const [state, setState] = useState<TutorialState>(restored);
  const [invite, setInvite] = useState<Tutorial|null>(null);
  const [progressReady, setProgressReady] = useState(false);
  const [saveWarning, setSaveWarning] = useState(false);
  const userId = user?.id;
  const isReadOnlyTestRole = user?.school_test_role_active === true && user.school_test_workspace_active !== true;
  const schoolType = user?.school_type;
  const available = useMemo(() => tutorialsForRole(currentViewRole,schoolType), [currentViewRole,schoolType]);
  const tutorial = state ? tutorialById(state.tutorialId,currentViewRole,schoolType) : null;
  const positions = tutorial ? tutorialStepPositions(tutorial,user) : [];
  const position = state ? positions.indexOf(state.step) : -1;
  const step = position >= 0 && state && tutorial ? tutorial.steps[state.step] : null;

  const persist = useCallback((item: Tutorial, index: number, status: 'active'|'completed'|'skipped') => {
    if (isReadOnlyTestRole) return;
    setSaveWarning(false);
    void api.saveTutorialProgress({tutorial_key:item.key,step:index,status}).catch(() => setSaveWarning(true));
  }, [isReadOnlyTestRole]);

  useEffect(() => {
    if (isLoading || !userId || isReadOnlyTestRole) return;
    let current = true;
    setProgressReady(false);
    setInvite(null);
    setSaveWarning(false);
    void api.getTutorialProgress().then(response => {
      if (!current) return;
      const saved = response.data.tutorials;
      const active = available.find(item => saved[item.key]?.status === 'active');
      const intro = available.find(item => item.key === 'student-quick-start') ?? available.find(item => item.key === 'getting-started');
      if (active) {
        const index = Math.min(active.steps.length-1,Math.max(0,saved[active.key].step));
        setState(existing => existing ?? {tutorialId:active.id,step:index,userId,schoolId:currentSchoolId,role:currentViewRole});
      } else if (intro && !saved[intro.key]) setInvite(intro);
      setProgressReady(true);
    }).catch(() => { if (current) { setProgressReady(true); setSaveWarning(true); } });
    return () => { current = false; };
  }, [available,currentSchoolId,currentViewRole,isLoading,isReadOnlyTestRole,userId]);

  useEffect(() => {
    if (state && !isLoading && (!user || !tutorial || position < 0 || state.userId !== user.id
        || state.schoolId !== currentSchoolId || state.role !== currentViewRole)) setState(null);
  }, [state,user,tutorial,position,isLoading,currentSchoolId,currentViewRole]);
  useEffect(() => {
    try {
      if (state) sessionStorage.setItem(storageKey,JSON.stringify(state));
      else sessionStorage.removeItem(storageKey);
    } catch { /* Account-backed progress is still available. */ }
  }, [state]);

  const goTo = (path: string) => {
    if (canOpen(user,path) && path !== location.pathname + location.search) navigate(path);
  };
  const start = (item: Tutorial) => {
    if (!userId || !item.roles.includes(currentViewRole)) return;
    const first = tutorialStepPositions(item,user)[0];
    if (first === undefined) return;
    setInvite(null);
    setState({tutorialId:item.id,step:first,userId,schoolId:currentSchoolId,role:currentViewRole});
    goTo(item.steps[first].path);
    persist(item,first,'active');
  };
  const close = () => setState(null);
  const move = (offset: number) => {
    if (!state || !tutorial) return;
    const index = positions[position + offset];
    if (index === undefined) return;
    setState({...state,step:index});
    goTo(tutorial.steps[index].path);
    persist(tutorial,index,'active');
  };
  const skipInvite = () => {
    if (invite) persist(invite,0,'skipped');
    setInvite(null);
  };
  const inScope = state && user && state.userId === user.id
    && state.schoolId === currentSchoolId && state.role === currentViewRole;
  const onStepPage = step && step.path === location.pathname + location.search;
  const introAvailable = invite && tutorialStepPositions(invite,user).length > 0;

  return <TutorialContext.Provider value={{ active:state,start,close }}>
    {children}
    {!isLoading && !user?.school_test_role_active && progressReady && introAvailable && !state &&
      <Dialog open onOpenChange={open => { if (!open) skipInvite(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><BookOpen className="h-5 w-5" />Welcome—would you like a quick tour?</DialogTitle>
            <DialogDescription>{invite.description}. We’ll open each page and highlight the feature for that step.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={skipInvite}>Not now</Button>
            <Button onClick={() => start(invite)}>Start tutorial</Button>
          </div>
        </DialogContent>
      </Dialog>}
    {!isLoading && inScope && tutorial && state && step && <>
      {onStepPage && <TutorialHighlight key={tutorial.id + ':' + state.step} target={tutorialTarget(step.path,position)} />}
      <aside aria-label="Active tutorial" className="fixed bottom-4 right-4 z-[70] w-[min(24rem,calc(100vw-2rem))] rounded-xl border bg-background shadow-2xl">
        <header className="rounded-t-xl bg-primary p-4 text-primary-foreground">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-xs opacity-80">{tutorial.title}</p><h2 className="font-semibold">{step.title}</h2></div>
            <button aria-label="Pause tutorial" onClick={close} className="rounded p-1 hover:bg-white/20"><X size={18}/></button>
          </div>
          <p className="mt-2 text-xs opacity-80">Step {position+1} of {positions.length}</p>
        </header>
        <div className="space-y-3 p-4">
          <p className="text-sm text-muted-foreground">{step.content}</p>
          {!onStepPage && <Button className="w-full" onClick={() => goTo(step.path)}>{step.action}</Button>}
          {saveWarning && <p className="text-xs text-muted-foreground" aria-live="polite">Account sync failed. Your next tutorial action will retry.</p>}
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" disabled={position===0} onClick={() => move(-1)}><ChevronLeft className="mr-1 h-4 w-4"/>Previous</Button>
            {position===positions.length-1 ? <Button className="flex-1" onClick={() => { persist(tutorial,state.step,'completed'); close(); }}>Complete</Button>
              : <Button className="flex-1" onClick={() => move(1)}>Next<ChevronRight className="ml-1 h-4 w-4"/></Button>}
          </div>
        </div>
      </aside>
    </>}
  </TutorialContext.Provider>;
}
