// Explicit test-client adaptation. Frozen seven/nine lanes retain their original requests.
// This is not used by application code or checkpoint-8 stale/concurrent request tests.
export function withRevisions(method,path,body,sql){
 if(!body)return body;
 if(method==='PUT'&&/^\/grades\/[^/]+$/.test(path)&&!Object.hasOwn(body,'expected_revision')){
  const row=sql('SELECT revision FROM grades WHERE id=?',[path.split('/').at(-1)])[0];return {...body,expected_revision:row?.revision??null};
 }
 const match=path.match(/^\/exams\/(\d+)\/marks$/);
 if(method==='POST'&&match&&Array.isArray(body.marks))return {...body,marks:body.marks.map(mark=>!mark||typeof mark!=='object'||!/^\d+$/.test(String(mark.student_id))||Object.hasOwn(mark,'expected_revision')?mark:{...mark,expected_revision:sql('SELECT revision FROM grades WHERE exam_id=? AND student_id=?',[match[1],mark.student_id])[0]?.revision??null})};
 return body;
}
