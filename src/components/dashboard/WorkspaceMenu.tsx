import { Link } from 'react-router-dom'
import type { MenuItem } from '@/config/roleMenuConfig'

type Props = {
  items: MenuItem[]
  pathname: string
  labelsVisible: boolean
  onNavigate?: () => void
}
function selected(items:MenuItem[],path:string){
  path=path.replace(/\/(?=[?#]|$)/,'')
  const route=path.split(/[?#]/)[0]
  if(route==='/dashboard/drivers' && items.some(item=>item.children?.some(child=>child.href==='/dashboard/staff'))) return selected(items,'/dashboard/staff')
  return items.find(item=>item.href===path)
    ?? items.find(item=>item.children?.some(child=>child.href?.split('?')[0]===route))
    ?? items.find(item=>item.href===route)
}
const icons:Record<string,string>={
  People:'#ff897a',Register:'#ffc93c',Messages:'#86edcb',Academics:'#75caff','My classes':'#75caff',Subjects:'#75caff','My subjects':'#75caff',
  Timetable:'#c9b6f2','My timetable':'#c9b6f2','Tests and marks':'#ff9a4a',Events:'#ff96c4',
  Reports:'#deb2ff',Services:'#f2bb4b',Tasks:'#92d9ff'
}
export function WorkspaceMenu({items,pathname,labelsVisible,onNavigate}:Props){
  const current=selected(items,pathname)
  return <nav aria-label="School workspace navigation" className="flex-1 overflow-y-auto px-3 py-4">
    <ul>{items.map(item=>{
      const Icon=item.icon
      return <li key={item.href} className={item.divider?'my-1 border-t border-white/20 pt-1':''}>
        <Link to={item.href!} title={item.label} aria-label={item.label} aria-current={item===current?'page':undefined}
          onClick={onNavigate} className={'flex items-center gap-3 rounded-xl px-3 py-2 font-medium '+(item===current?
            'bg-sidebar-primary text-sidebar-primary-foreground':'text-sidebar-foreground hover:bg-sidebar-accent')}>
          {Icon&&<Icon size={20} aria-hidden="true" color={item===current?'currentColor':icons[item.label]??'#86deac'}/>}
          {labelsVisible&&item.label}
        </Link>
      </li>
    })}</ul>
  </nav>
}
export function PhoneDock({items,pathname,more}:{items:MenuItem[],pathname:string,more:()=>void}){
  const current=selected(items,pathname)
  return <div data-phone-dock className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden">
    {items.slice(0,3).map(item=>{
      const Icon=item.icon
      return <Link key={item.href} to={item.href!} aria-current={item===current?"page":undefined} className={'flex min-h-16 flex-col items-center justify-center px-1 text-center text-sm leading-tight '+(item===current?'bg-primary text-primary-foreground':'')}>
        {Icon&&<Icon size={21}/>}{item.label}
      </Link>
    })}
    <button onClick={more} className="text-sm font-semibold">More</button>
  </div>
}
