type PdfTextItem={str?:string;hasEOL?:boolean};

export function joinPdfTextItems(items:PdfTextItem[]):string{
  let text='';
  for(const item of items){
    if(typeof item.str!=='string')continue;
    text+=item.str;
    text+=item.hasEOL?'\n':' ';
  }
  return text.replace(/[ \t]+\n/g,'\n').replace(/[ \t]{2,}/g,' ').trim();
}

export async function readTextPdf(file:File,{maxBytes=10*1024*1024,maxPages=30}:{maxBytes?:number;maxPages?:number}={}){
  if(file.type!=='application/pdf'||!file.name.toLowerCase().endsWith('.pdf'))throw new Error('Choose a PDF document.');
  if(file.size<1||file.size>maxBytes)throw new Error(`The PDF must be between 1 byte and ${Math.round(maxBytes/1024/1024)} MB.`);
  const bytes=new Uint8Array(await file.arrayBuffer());
  const[{getDocument,GlobalWorkerOptions},worker]=await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  GlobalWorkerOptions.workerSrc=worker.default;
  // PDF.js may transfer the bytes to its worker, so hash them before opening it.
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(value=>value.toString(16).padStart(2,'0')).join('');
  const task=getDocument({data:bytes});
  try {
    const pdf=await task.promise;
    if(pdf.numPages>maxPages)throw new Error(`The PDF has ${pdf.numPages} pages; the review limit is ${maxPages}.`);
    const pages:string[]=[];
    for(let pageNumber=1;pageNumber<=pdf.numPages;pageNumber++){
      const page=await pdf.getPage(pageNumber),content=await page.getTextContent();
      pages.push(joinPdfTextItems(content.items.filter(item=>'str'in item).map(item=>({str:item.str,hasEOL:'hasEOL'in item&&item.hasEOL}))));
    }
    const text=pages.filter(Boolean).join('\n').trim();
    if(!text)throw new Error('This appears to be an image-only or scanned PDF. Use a text-based PDF or enter the details manually.');
    return{text,digest,pages:pdf.numPages};
  } finally {
    await task.destroy();
  }
}
