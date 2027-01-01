import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { LibraryPdfPreview } from '@/components/core/LibraryPdfPreview';

export type PrivatePdf = {file:Blob; title:string};
export function PrivatePdfDialog({value,close}:{value?:PrivatePdf;close:()=>void}){
  return <Dialog open={!!value} onOpenChange={open=>{if(!open)close();}}>
    <DialogContent className="max-w-4xl max-h-[90dvh] overflow-auto">
      <DialogTitle className="break-words pr-6">{value?.title}</DialogTitle>
      {value&&<LibraryPdfPreview file={value.file}/>}
    </DialogContent>
  </Dialog>;
}
