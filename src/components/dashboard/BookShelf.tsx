import type {ReactNode} from 'react'
import type {Row} from '@/components/core/resourceRows'
import {picture} from './CampusPictures'

const bindings=['bg-teal-900','bg-indigo-900','bg-rose-900','bg-sky-900','bg-orange-900']

export function BookShelf({rows,late,actions}:{rows:Row[],late:Set<string>,actions:(book:Row)=>ReactNode}){
 if(!rows.length)return <div className="p-5 text-center"><img className="mx-auto h-32" src={picture('library-empty')} alt=""/>No books to show</div>
 return <section data-tour="resource-list" aria-label="Bookshelf" className="grid gap-y-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
  {rows.map(book=>{
    const copies=Number(book.available_copies)
    const overdue=late.has(String(book.id))
    return <article key={String(book.id)} className="min-w-0">
      <div className="flex h-64 items-end justify-center border-b-8 border-amber-800 bg-amber-50/70 dark:bg-amber-950/20">
        <div className={'flex h-52 w-40 origin-bottom-left flex-col justify-between rounded-r-xl border-l-8 border-black/20 p-4 text-white shadow-lg '+bindings[Number(book.id)%bindings.length]+(overdue?' -rotate-6':'')}>
          <span className="truncate text-xs uppercase tracking-widest">{String(book.category||'Library')}</span>
          <h2 title={String(book.title)} className="line-clamp-4 break-words font-serif text-xl font-bold leading-tight">{String(book.title)}</h2>
          <p className="truncate border-t border-white/40 pt-2 text-sm">{String(book.author||book.location||'')}</p>
        </div>
      </div>
      <div className="space-y-2 px-3 pt-3 text-center">
        <div aria-hidden="true" className="flex min-h-2 justify-center gap-1">
         {Array.from({length:Math.min(12,copies)},(_,i)=><span key={i} className="h-2 w-2 rounded-full bg-primary"/>)}
         {copies>12&&<small>+{copies-12}</small>}
        </div>
        <p>{copies} of {String(book.total_copies)} available</p>
        {overdue&&<strong className="block text-amber-800 dark:text-amber-300">Overdue loan</strong>}
        <div className="flex flex-wrap justify-center gap-2">{actions(book)}</div>
      </div>
    </article>
  })}
 </section>
}