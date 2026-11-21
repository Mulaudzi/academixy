// New-document boundary: preserve the existing public500ms/8000ms observer contract.
// Do not navigate away while this document is still loading its font set.
export function waitForDocumentReady(page,quiet){
 return quiet.wait(()=>page.evaluate(()=>document.readyState==='complete'&&document.fonts.status==='loaded'));
}
