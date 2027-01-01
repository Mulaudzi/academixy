import { Button } from './button';

const illustrations:Record<string,string> = {
  content:'no-content-backpack',folder:'folder-empty', live:'no-live-class', timetable:'no-class-today',
  messages:'no-messages', assignments:'no-assignments', results:'no-results', grades:'no-results',
  attendance:'no-attendance', assessments:'no-assessments', exams:'no-assessments', transport:'no-transport',
  library:'library-empty', search:'no-search-results', events:'no-events', guide:'no-guide',
  error:'something-broke', denied:'no-access', done:'all-done',
};

export function EmptyState({kind,title,detail,action,onAction}:{
  kind:string; title:string; detail:string; action:string; onAction:()=>void
}) {
  return <div className="mx-auto max-w-sm space-y-2 p-4 text-center">
    <img className="mx-auto h-28 max-w-full" alt="" src={import.meta.env.BASE_URL+'academixy-art/'+(illustrations[kind]??'no-content-backpack')+'.svg'}/>
    <h3 className="text-lg font-semibold">{title}</h3>
    <p role="status">{detail}</p>
    <Button type="button" variant="outline" onClick={onAction}>{action}</Button>
  </div>;
}
