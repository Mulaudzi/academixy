const {chromium}=require('playwright')
const ts=require('typescript')
const fs=require('fs')
const assert=require('node:assert/strict')
const source=ts.transpileModule(fs.readFileSync('src/lib/branding.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
async function test(){
 const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']})
 try{
  const page=await browser.newPage()
  await page.route('**/*',route=>route.abort())
  await page.addScriptTag({content:'window.exports={};'+source})
  const results=await page.evaluate(async()=>{
    const {applyBranding,paletteFromLogoFile,contrastBetween}=window.exports
    const ctx=document.createElement('canvas').getContext('2d')
    function rgb(value){
      ctx.fillStyle='hsl('+value+')'
      return ctx.fillStyle
    }
    const root=document.documentElement
    const results=[]
    for(const [type,colour] of Object.entries({pale:'#fbe79c',dark:'#140442',grey:'#808080',colourful:'#4b0b51'})){
      ctx.fillStyle=colour
      ctx.fillRect(0,0,300,150)
      if(type==='colourful'){ctx.fillStyle='#ff7700';ctx.fillRect(0,0,90,150)}
      const blob=await new Promise(resolve=>ctx.canvas.toBlob(resolve))
      const palette=await paletteFromLogoFile(blob,new AbortController().signal)
      applyBranding(palette?{...palette,mode:'logo'}:undefined)
      const custom=!!root.dataset.schoolPalette
      for(const theme of ['light','dark']){
        const read=name=>rgb(root.style.getPropertyValue('--school-'+theme+'-'+name))
        results.push({type,theme,custom,...(custom?{
          button:contrastBetween(read('button'),read('button-foreground')),
          menu:contrastBetween(read('menu'),'#151515'),
          link:contrastBetween(read('link'),theme==='dark'?'#191919':'#ffffff'),
          distinct:read('button')!==read('highlight')
        }:{})})
      }
    }
    applyBranding()
    if(root.dataset.schoolPalette||root.style.length)throw Error('Palette survived exit')
    return results
  })
  console.table(results)
  for(const row of results){
   assert.equal(row.custom,row.type!=='grey')
   if(row.custom){assert(row.button>=4.5&&row.menu>=5.5&&row.link>=4.5);assert(row.distinct)}
  }
 }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1})
