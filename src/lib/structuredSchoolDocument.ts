export const schoolImportResources=['parents','teachers','staff','drivers','classes','subjects','students','admissions'] as const;
export type SchoolImportResource=typeof schoolImportResources[number];

/**
 * Extract explicit CSV sections from text recovered from a PDF. This parser is
 * intentionally strict: it never infers record boundaries or field meanings.
 * The extracted CSV still has to pass the server's normal preview validation.
 */
export function parseStructuredSchoolDocument(text:string):Map<SchoolImportResource,string>{
  const sections=new Map<SchoolImportResource,string>();
  const normalized=text.replace(/\r\n?/g,'\n');
  for(const resource of schoolImportResources){
    const pattern=new RegExp(`BEGIN\\s+ACADEMIXY\\s+${resource.toUpperCase()}\\s+CSV\\s*\\n([\\s\\S]*?)\\n\\s*END\\s+ACADEMIXY\\s+${resource.toUpperCase()}\\s+CSV`,'gi');
    const matches=[...normalized.matchAll(pattern)];
    if(matches.length>1)throw new Error(`The PDF contains more than one ${resource} section.`);
    const csv=matches[0]?.[1]?.trim();
    if(csv)sections.set(resource,csv+'\r\n');
  }
  if(!sections.size)throw new Error('No supported Academixy CSV sections were found in this PDF. Use the BEGIN/END ACADEMIXY … CSV markers shown below.');
  return sections;
}
