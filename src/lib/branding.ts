export type SchoolBranding={primary?:string;secondary?:string;accent?:string;logo?:string};
const hex=/^#[0-9a-f]{6}$/i;
export function hexToHsl(value:string){
 if(!hex.test(value))return null;const r=parseInt(value.slice(1,3),16)/255,g=parseInt(value.slice(3,5),16)/255,b=parseInt(value.slice(5,7),16)/255,max=Math.max(r,g,b),min=Math.min(r,g,b);let h=0,s=0;const l=(max+min)/2,d=max-min;
 if(d){s=d/(1-Math.abs(2*l-1));if(max===r)h=60*(((g-b)/d)%6);else if(max===g)h=60*((b-r)/d+2);else h=60*((r-g)/d+4);if(h<0)h+=360;}
 return `${Math.round(h)} ${Math.round(s*100)}% ${Math.round(l*100)}%`;
}
export function foregroundForHex(value:string){
 if(!hex.test(value))return null;
 const channels=[value.slice(1,3),value.slice(3,5),value.slice(5,7)].map(part=>{const channel=parseInt(part,16)/255;return channel<=0.03928?channel/12.92:((channel+0.055)/1.055)**2.4;});
 const luminance=0.2126*channels[0]+0.7152*channels[1]+0.0722*channels[2];
 return luminance>0.179?'0 0% 0%':'0 0% 100%';
}
export function applyBranding(branding?:SchoolBranding|null){
 const root=document.documentElement;
 for(const[key,variable,foreground]of [['primary','--primary','--primary-foreground'],['secondary','--secondary','--secondary-foreground'],['accent','--accent','--accent-foreground']]as const){
  const color=branding?.[key],hsl=color?hexToHsl(color):null,text=color?foregroundForHex(color):null;
  if(hsl&&text){root.style.setProperty(variable,hsl);root.style.setProperty(foreground,text);}
  else{root.style.removeProperty(variable);root.style.removeProperty(foreground);}
 }
}
