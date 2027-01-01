export type BrandingMode = 'academixy' | 'school' | 'logo';
export type SchoolBranding={mode?: BrandingMode;primary?:string;secondary?:string;accent?:string;logo?:string};
const hex=/^#[0-9a-f]{6}$/i;
export function hexToHsl(value:string){
 if(!hex.test(value))return null;const r=parseInt(value.slice(1,3),16)/255,g=parseInt(value.slice(3,5),16)/255,b=parseInt(value.slice(5,7),16)/255,max=Math.max(r,g,b),min=Math.min(r,g,b);let h=0,s=0;const l=(max+min)/2,d=max-min;
 if(d){s=d/(1-Math.abs(2*l-1));if(max===r)h=60*(((g-b)/d)%6);else if(max===g)h=60*((b-r)/d+2);else h=60*((r-g)/d+4);if(h<0)h+=360;}
 return `${Math.round(h)} ${Math.round(s*100)}% ${Math.round(l*100)}%`;
}
function rgb(value: string) {
  return [1, 3, 5].map(index => parseInt(value.slice(index,index+2),16));
}

function luminance(value: string) {
  const linear = rgb(value).map(n => n / 255).map(n => n <= 0.04045 ? n/12.92 : ((n+0.055)/1.055)**2.4);
  return 0.2126*linear[0] + 0.7152*linear[1] + 0.0722*linear[2];
}

export function contrastBetween(a: string, b: string) {
  const [light,dark] = [luminance(a),luminance(b)].sort((x,y) => y-x);
  return (light+0.05)/(dark+0.05);
}

export function foregroundForHex(value: string) {
  return hex.test(value) ? (luminance(value)>0.179 ? '0 0% 0%' : '0 0% 100%') : null;
}

const themes = [['light','#ffffff',0],['dark','#191919',255]] as const;
const colourKeys = ['primary','secondary','accent'] as const;

export function brandingMode(branding?: SchoolBranding | null): BrandingMode {
  if (branding?.mode) return branding.mode;
  if (colourKeys.some(key => hex.test(branding?.[key] ?? ''))) return 'school';
  return branding?.logo ? 'logo' : 'academixy';
}

export function paletteNeedsAdjustment(value: string) {
  return hex.test(value) && themes.some(([,surface]) => contrastBetween(value,surface)<4.5);
}

function accessibleTone(colour: string, surface: string, target: number, minimum = 4.5) {
  for (let amount=0; amount<=100; amount+=2) {
    const tone = colorString(rgb(colour).map(channel => channel + (target-channel)*amount/100));
    if (contrastBetween(tone,surface) >= minimum) return tone;
  }
  return target ? '#ffffff' : '#000000';
}

const tones = ['button','button-foreground','link','menu','banner','quiet','highlight'] as const;
type Tone = typeof tones[number];

export function workspacePalette(primary: string, accent: string, dark: boolean): Record<Tone,string> {
  const surface = dark ? '#191919' : '#ffffff';
  const [hue,saturation] = hexToHsl(primary)?.split(' ') ?? ['145','71%'];
  return {
    button: hexToHsl(primary) ?? '145 71% 42%',
    'button-foreground': foregroundForHex(primary) ?? '0 0% 100%',
    link: hexToHsl(accessibleTone(primary,surface,dark ? 255 : 0,4.6))!,
    menu: hexToHsl(accessibleTone(primary,'#151515',255,5.6))!,
    banner: hue+' '+saturation+' '+(dark ? '19%' : '85%'),
    quiet: hue+' '+saturation+' '+(dark ? '13%' : '95%'),
    highlight: hexToHsl(accent) ?? hue+' '+saturation+' 55%',
  };
}

export function applyBranding(branding?: SchoolBranding | null) {
  const root = document.documentElement;
  const primary = branding?.primary ?? '';
  const custom = brandingMode(branding) !== 'academixy' && hex.test(primary);
  for (const [theme] of themes) {
    const palette = custom ? workspacePalette(primary,branding?.accent ?? '',theme==='dark') : null;
    for (const key of tones) {
      const property = '--school-'+theme+'-'+key;
      if (palette) root.style.setProperty(property,palette[key]);
      else root.style.removeProperty(property);
    }
  }
  if (custom) root.dataset.schoolPalette='custom';
  else delete root.dataset.schoolPalette;
}

const managedSchoolLogo = /^\/api\/branding\/schools\/[1-9]\d*\/logo\/[1-9]\d*$/;

function colorString(rgb: number[]): string {
  return '#' + rgb.map(value => Math.round(value).toString(16).padStart(2, '0')).join('');
}

export function paletteFromPixels(pixels: ArrayLike<number>): SchoolBranding | null {
  const colors = new Map<number, { weight: number; count: number; rgb: number[] }>();
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    const rgb = [pixels[index], pixels[index+1], pixels[index+2]];
    if (pixels[index+3] < 180) continue;
    const max = Math.max(...rgb), min = Math.min(...rgb);
    const chroma = max-min;
    if (max < 24 || min > 236 || chroma < 20) continue;
    const id = (rgb[0] >> 5) * 64 + (rgb[1] >> 5) * 8 + (rgb[2] >> 5);
    const bucket = colors.get(id) ?? { weight:0, count:0, rgb:[0,0,0] };
    bucket.weight += 1 + chroma / 96;
    bucket.count++;
    rgb.forEach((value, channel) => { bucket.rgb[channel] += value; });
    colors.set(id,bucket);
  }
  const ranked = [...colors.values()].sort((a,b) => b.weight-a.weight)
    .map(bucket => bucket.rgb.map(value=>value/bucket.count));
  const primary = ranked[0];
  if (!primary) return null;
  const accent = ranked.find(color => color.reduce((delta,value,channel)=>delta + (value-primary[channel])**2,0) > 110**2)
    ?? primary.map(value=> value * 0.7 + 255 * 0.3);
  return {
    primary: colorString(primary),
    secondary: colorString(primary.map(value => value * 0.13 + 255 * 0.87)),
    accent: colorString(accent),
  };
}

export async function resolveLogoPalette(logo: string | undefined, signal: AbortSignal): Promise<SchoolBranding | null> {
  if (!logo) return null;
  const url = new URL(logo, window.location.origin);
  if (url.origin !== window.location.origin || !managedSchoolLogo.test(url.pathname) || url.search || url.hash) return null;
  const result = await fetch(url, {signal,credentials:'same-origin',redirect:'error'});
  if (!result.ok || result.headers.get('Content-Type')?.split(';')[0] !== 'image/png') return null;
  const blob = await result.blob();
  if (blob.size > 4*1024*1024 || signal.aborted) return null;
  return paletteFromLogoFile(blob, signal);
}

export async function paletteFromLogoFile(blob: Blob, signal: AbortSignal): Promise<SchoolBranding | null> {
  const bitmap = await createImageBitmap(blob, {resizeWidth:48,resizeHeight:48,resizeQuality:'medium'});
  try {
    const canvas = document.createElement('canvas');
    canvas.width=48;
    canvas.height=48;
    const context = canvas.getContext('2d',{willReadFrequently:true});
    if (!context || signal.aborted) return null;
    context.drawImage(bitmap,0,0,48,48);
    return paletteFromPixels(context.getImageData(0,0,48,48).data);
  } finally {
    bitmap.close();
  }
}
