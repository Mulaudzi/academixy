// Renderer for the supplied, untransformed, indexed campus model only.
type Model = {
  nodes: {name:string, children?: number[], mesh?: number}[]
  meshes: {primitives:{indices:number, attributes:{POSITION:number}, material:number}[]}[]
  materials: {name:string}[]
  accessors: {bufferView:number, byteOffset?:number, count:number}[]
  bufferViews: {byteOffset?:number}[]
}

export async function mount(canvas:HTMLCanvasElement, signal:AbortSignal) {
  const response=await fetch('/online-campus/campus.glb',{signal})
  if(!response.ok) return
  const data=await response.arrayBuffer()
  if(signal.aborted) return
  const size=new DataView(data).getUint32(12,true)
  const model:Model=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,size)))
  const offset=(a:number)=>28+size+(model.bufferViews[model.accessors[a].bufferView].byteOffset||0)+(model.accessors[a].byteOffset||0)
  const gl=canvas.getContext('webgl',{antialias:true,alpha:true})
  if(!gl) return
  const program=gl.createProgram()!
  function shader(type:number,source:string) {
    const sh=gl!.createShader(type)!
    gl!.shaderSource(sh,source)
    gl!.compileShader(sh)
    gl!.attachShader(program,sh)
    gl!.deleteShader(sh)
  }
  shader(gl.VERTEX_SHADER,`
    attribute vec3 position, color;
    uniform vec2 tilt, shift;
    uniform float strength;
    varying vec3 rgb;
    void main(){
      vec3 p=position+vec3(shift,0.)-vec3(10.5,0.,10.5);
      float x=p.x*cos(tilt.x)-p.z*sin(tilt.x);
      float z=p.z*cos(tilt.x)+p.x*sin(tilt.x);
      float y=(x+z)*(15.+tilt.y*20.)-p.y*30.;
      gl_Position=vec4((x-z)*25.98/555.,-y/465.,-(x+z+p.y)/40.,1.);
      rgb=mix(vec3(.81,.94,.85),color,strength);
    }`)
  shader(gl.FRAGMENT_SHADER,'precision mediump float; varying vec3 rgb; void main(){gl_FragColor=vec4(rgb,1.);}')
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) {gl.deleteProgram(program);return}
  gl.useProgram(program)
  const vertices:number[]=[]
  const parts=model.nodes.filter(n=>n.children).map(group=>{
    const start=vertices.length/6
    for(const i of group.children!) {
      const primitive=model.meshes[model.nodes[i].mesh!].primitives[0]
      const a=primitive.attributes.POSITION
      const points=new Float32Array(data,offset(a),model.accessors[a].count*3)
      const ids=new Uint32Array(data,offset(primitive.indices),model.accessors[primitive.indices].count)
      const hex=model.materials[primitive.material].name.slice(1)
      const color=[0,2,4].map(j=>parseInt(hex.slice(j,j+2),16)/255)
      for(let j=0;j<ids.length;j+=3) {
        const [v,b,c]=[ids[j]*3,ids[j+1]*3,ids[j+2]*3]
        const u=[0,1,2].map(k=>points[b+k]-points[v+k])
        const w=[0,1,2].map(k=>points[c+k]-points[v+k])
        const nx=u[1]*w[2]-u[2]*w[1], ny=u[2]*w[0]-u[0]*w[2], nz=u[0]*w[1]-u[1]*w[0]
        const light=.76+.26*Math.abs(ny+.55*nz)/(Math.hypot(nx,ny,nz)||1)
        for(const index of [v,b,c]) vertices.push(points[index],points[index+1],points[index+2],...color.map(x=>x*light))
      }
    }
    return {name:group.name,start,count:vertices.length/6-start}
  })
  const buffer=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
  for(const [index,name] of ['position','color'].entries()){
    const loc=gl.getAttribLocation(program,name)
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc,3,gl.FLOAT,false,24,index*12)
  }
  gl.enable(gl.DEPTH_TEST)
  const [tilt,shift,strength]=['tilt','shift','strength'].map(k=>gl.getUniformLocation(program,k))
  const stage=canvas.parentElement!
  let dx=0,dy=0,x=0,y=0,frame=0
  stage.addEventListener('pointermove',e=>{
    const r=stage.getBoundingClientRect()
    dx=((e.clientX-r.left)/r.width-.5)*.20
    dy=((e.clientY-r.top)/r.height-.5)*.14
  },{signal})
  stage.addEventListener('pointerleave',()=>{dx=dy=0},{signal})
  function draw(ms:number) {
    if(signal.aborted || !gl || gl.isContextLost()) return
    x+=(dx-x)*.09
    y+=(dy-y)*.09
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.uniform2f(tilt,x,y)
    const lit=stage.dataset.lit?.split(' ')||[]
    for(const p of parts) {
      const hover=stage.dataset.hover===p.name
      gl.uniform2f(shift,p.name==='bus'?Math.sin(ms/1650)*1.85:0,hover?.64:0)
      gl.uniform1f(strength,hover||lit.includes(p.name)||['trees1','ground','road'].includes(p.name)?1:.48)
      gl.drawArrays(gl.TRIANGLES,p.start,p.count)
    }
    canvas.style.opacity='1'
    frame=requestAnimationFrame(draw)
  }
  const observer=new IntersectionObserver(([entry])=>{
    cancelAnimationFrame(frame)
    if(entry.isIntersecting) frame=requestAnimationFrame(draw)
  })
  observer.observe(stage)
  const hide=()=>{canvas.style.opacity='0'}
  canvas.addEventListener('webglcontextlost',hide,{signal})
  signal.addEventListener('abort',()=>{
    hide()
    observer.disconnect()
    cancelAnimationFrame(frame)
    gl.deleteBuffer(buffer)
    gl.deleteProgram(program)
  },{once:true})
}
