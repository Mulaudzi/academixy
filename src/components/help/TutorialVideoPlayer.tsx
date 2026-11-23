import {useEffect,useState} from 'react';
import {Pause,Play,RotateCcw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Progress} from '@/components/ui/progress';

export function TutorialVideoPlayer({title,slides}:{title:string;slides:string[]}){
 const[index,setIndex]=useState(0);const[playing,setPlaying]=useState(false);
 useEffect(()=>{if(!playing)return;const timer=window.setInterval(()=>setIndex(current=>{if(current>=slides.length-1){setPlaying(false);return current;}return current+1;}),3500);return()=>window.clearInterval(timer);},[playing,slides.length]);
 if(!slides.length)return null;
 return <section aria-label={`${title} video tutorial`} className="overflow-hidden rounded-xl border bg-slate-950 text-white"><div className="flex aspect-video items-center justify-center bg-gradient-to-br from-primary/80 via-slate-900 to-slate-950 p-8 text-center"><div><p className="mb-3 text-xs font-semibold uppercase tracking-[0.25em] text-white/60">Academixy visual tutorial</p><h3 className="text-2xl font-semibold">{slides[index]}</h3><p className="mt-4 text-sm text-white/70">Scene {index+1} of {slides.length}</p></div></div><div className="space-y-3 p-4"><Progress value={(index+1)/slides.length*100} aria-label={`Video progress ${index+1} of ${slides.length}`}/><div className="flex items-center justify-between"><Button size="sm" variant="secondary" onClick={()=>setPlaying(value=>!value)}>{playing?<><Pause className="mr-2 h-4 w-4"/>Pause</>:<><Play className="mr-2 h-4 w-4"/>Play</>}</Button><Button size="sm" variant="ghost" className="text-white hover:text-white" onClick={()=>{setPlaying(false);setIndex(0);}}><RotateCcw className="mr-2 h-4 w-4"/>Restart</Button></div></div></section>;
}
