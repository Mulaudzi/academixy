export type SchoolBranding={primary?:string;secondary?:string;accent?:string;logo?:string};
const hex=/^#[0-9a-f]{6}$/i;
export function hexToHsl(value:string){
 if(!hex.test(value))return null;const r=parseInt(value.slice(1,3),16)/255,g=parseInt(value.slice(3,5),16)/255,b=parseInt(value.slice(5,7),16)/255,max=Math.max(r,g,b),min=Math.min(r,g,b);let h=0,s=0;const l=(max+min)/2,d=max-min;
 if(d){s=d/(1-Math.abs(2*l-1));if(max===r)h=60*(((g-b)/d)%6);else if(max===g)h=60*((b-r)/d+2);else h=60*((r-g)/d+4);if(h<0)h+=360;}
 return `${Math.round(h)} ${Math.round(s*100)}% ${Math.round(l*100)}%`;
}
export function applyBranding(branding?:SchoolBranding|null){
 const root=document.documentElement;for(const[key,variable]of [['primary','--primary'],['secondary','--secondary'],['accent','--accent']]as const){const hsl=branding?.[key]?hexToHsl(branding[key]!):null;if(hsl)root.style.setProperty(variable,hsl);else root.style.removeProperty(variable);}
}
