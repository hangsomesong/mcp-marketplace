// A torus knot sampled as a luminous point cloud. No third-party graphics.
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
let tick=0
function paint(t=0){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio,2)
  canvas.width=w*d; canvas.height=h*d
  const k=Math.min(w/620,h/450)
  ctx.setTransform(k*d,0,0,k*d,w*d*.52,h*d*.5)
  const {sin,cos,PI}=Math
  const glow=ctx.createRadialGradient(0,0,15,0,0,250)
  glow.addColorStop(0,'#421a0e');glow.addColorStop(1,'#0a0a0b00')
  ctx.fillStyle=glow;ctx.fillRect(-270,-270,540,540)
  for(let i=-13;i<=13;i++)for(let j=-9;j<=9;j++){
    ctx.fillStyle='#393332';ctx.fillRect(i*23,j*23,1.4,1.4)
  }
  ctx.strokeStyle='#6d4939';ctx.lineWidth=.65
  for(let a of [.46,-.57]){
    ctx.beginPath();ctx.ellipse(0,0,285,93,a,0,2*PI);ctx.stroke()
  }
  ctx.globalCompositeOperation='lighter'
  for(let i=0;i<390;i++){
    const u=2*PI*i/390,phi=2*u+.36,theta=3*u+t
    for(let j=0;j<67;j++){
      let v=2*PI*j/67+u*2, r=119+57*cos(theta)+37*cos(v),
          x=r*cos(phi),y=r*sin(phi),z=66*sin(theta)+37*sin(v),
          b=(z+110)/213, Y=y*.81+z*.58
      let s=.76+1.12*b+.35*sin(v*4)
      ctx.fillStyle=b>.76?'#ff9b60':b>.52?'#ff6228':'#cf4316'
      ctx.globalAlpha=.17+.7*b*b
      ctx.fillRect(x*1.09,Y,s,s)
    }
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over'
  ;[[-250,-104],[239,-130],[-219,143],[235,114]].forEach(([x,y],i)=>{
    ctx.fillStyle='#ff783e';ctx.shadowBlur=16;ctx.shadowColor='#ff6032'
    ctx.beginPath();ctx.arc(x,y,4,0,7);ctx.fill();ctx.shadowBlur=0
    ctx.beginPath();ctx.arc(x,y,10,0,7);ctx.stroke()
    ctx.fillStyle='#c4a191';ctx.font='11px monospace';ctx.fillText('MCP 0'+(i+1),x-20,y+(y>0?26:-17))
  })
}
function frame(now){
  if(now-tick>66 && canvas.getBoundingClientRect().bottom>0){paint(now*.00014);tick=now}
  requestAnimationFrame(frame)
}
paint();window.addEventListener('resize',()=>paint())
if(!matchMedia('(prefers-reduced-motion: reduce)').matches)requestAnimationFrame(frame)
