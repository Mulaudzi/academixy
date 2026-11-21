// Public request-event500ms quiet with the legacy8000ms deadline. No SDK internals or retries.
export function observeNetworkQuiet(page){
 const active=new Set(),sleepers=new Set(),cancellers=new Set();let lastActivity=Date.now(),disposed=false;
 const started=request=>{active.add(request);lastActivity=Date.now();};
 const settled=request=>{active.delete(request);lastActivity=Date.now();};
 const snapshot=()=>({pending:active.size,quietForMs:Math.max(0,Date.now()-lastActivity),disposed});
 function dispose(){if(disposed)return;disposed=true;page.off('request',started);page.off('requestfinished',settled);page.off('requestfailed',settled);page.off('close',dispose);active.clear();for(const wake of [...sleepers])wake();for(const cancel of [...cancellers])cancel();}
 function sleep(ms){return new Promise(resolve=>{const wake=()=>{clearTimeout(timer);sleepers.delete(wake);resolve();};const timer=setTimeout(wake,ms);sleepers.add(wake);});}
 page.on('request',started);page.on('requestfinished',settled);page.on('requestfailed',settled);page.on('close',dispose);
 return{snapshot,dispose,async wait(ready=async()=>true){const begin=Date.now(),deadline=begin+8000;let timer,cancel;
 const timeout=()=>{const error=Error(`Timed out after8000ms waiting for500ms network quiet and UI readiness (${active.size} pending requests)`);error.name='NetworkQuietTimeoutError';return error;};
 const cancellation=new Promise((_,reject)=>{cancel=()=>reject(Error('Network readiness observer is closed'));cancellers.add(cancel);const expire=()=>{const remaining=deadline-Date.now();if(remaining>0){timer=setTimeout(expire,remaining);return;}reject(timeout());};timer=setTimeout(expire,Math.max(1,deadline-Date.now()));});
 const observe=async()=>{while(Date.now()<deadline){if(disposed)throw Error('Network readiness observer is closed');if(active.size===0&&Date.now()-lastActivity>=500&&await ready()){if(disposed)throw Error('Network readiness observer is closed');if(Date.now()<deadline&&active.size===0&&Date.now()-lastActivity>=500)return{...snapshot(),waitedMs:Date.now()-begin};}await sleep(Math.max(1,Math.min(25,deadline-Date.now())));}throw timeout();};
 try{return await Promise.race([observe(),cancellation]);}catch(error){dispose();throw error;}finally{clearTimeout(timer);cancellers.delete(cancel);}
 }};
}
