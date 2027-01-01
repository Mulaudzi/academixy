export function acceptsSchoolPdf(file:File, limitMB=2){
  return file.size>0&&file.size<=limitMB*1024*1024&&/\.pdf$/i.test(file.name);
}
