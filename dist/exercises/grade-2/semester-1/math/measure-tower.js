// Orthographic isometric projection. Each unit on the three axes has equal length.
function towerDiagram(q,item){
 const mono=q.type===5
 const ink=mono?'#171717':'#293e42'
 const palettes={
  slab:['#b4ddff','#74b8ed','#4389c5'],cube:['#ffe3a2','#ffbd58','#dc8831'],
  disk:['#abebd8','#5cc6aa','#349883'],post:['#ffc6ba','#f48c78','#ce594b']
 }
 const shapes={slab:'长方体',cube:'正方体',disk:'扁圆柱',post:'高圆柱'}
 const unit=14
 const axis=Math.sqrt(3)/2
 function piece({shape,h},cx,base,offset=0){
  const [top,front,side]=mono?['white','white','white']:palettes[shape]
  const height=h*unit
  if(shape==='post'||shape==='disk'){
   const radius=(shape==='disk'?3.5:1.5)*unit
   const rx=radius*Math.sqrt(1.5),ry=radius*Math.SQRT1_2
   const y=base-height
   return `<path fill="${front}" d="M${cx-rx} ${y}v${height}a${rx} ${ry} 0 0 0 ${2*rx} 0v-${height}Z"/>
    <ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="${ry}" fill="${top}"/>`
  }
  const w=(shape==='cube'?h:8)/2,d=(shape==='cube'?h:5)/2
  const point=(x,y,z)=>[cx+axis*(x+offset-y)*unit,base+(x+offset+y)*unit/2-z*unit].join(',')
  const face=(fill,...points)=>`<polygon fill="${fill}" points="${points.join(' ')}"/>`
  const near=point(w,d,h),left=point(-w,d,h),right=point(w,-d,h)
  return face(front,left,near,point(w,d,0),point(-w,d,0))+
    face(side,near,right,point(w,-d,0),point(w,d,0))+
    face(top,left,point(-w,-d,h),right,near)
 }
 const outline=`stroke="${ink}" stroke-linejoin="round" stroke-width="1.6"`
 const legend=q.pieces.map(p=>{
  const edge={cube:3*axis,slab:6.5*axis,disk:3.5*Math.sqrt(1.5),post:1.5*Math.sqrt(1.5)}[p.shape]
  const end=90+(p.shape==='slab'?10.5:0),start=end-p.h*unit
  return `<div><svg viewBox="0 -16 212 164" aria-hidden="true">
   <g ${outline}>${piece(p,84,90)}
    <path fill="none" d="M${84+edge*unit} ${start}H184 M${84+edge*unit} ${end}H184 M177 ${start}V${end}"/>
    <path fill="${ink}" d="M173 ${start+6}l4 -6 4 6Z M173 ${end-6}l4 6 4 -6Z"/>
   </g><text x="197" y="${(start+end)/2+8}" text-anchor="middle" font-size="24" fill="${ink}">${p.h}</text>
  </svg><span data-pinyin>${shapes[p.shape]} · ${p.h} 厘米</span></div>`
 }).join('')
 let base=58+unit*q.answer
 const layers=q.layers.map(({n,h,shape},k)=>{
  const selected=item.marks.includes(k)
  const pieces=Array.from({length:n},(_,j)=>piece({shape,h},135,base,(j-(n-1)/2)*h)).join('')
  const mark=selected?`<text x="242" y="${base-unit*h/2+6}" stroke="none" fill="${ink}" font-size="22">✓</text>`:''
  base-=unit*h
  return `<g role="button" tabindex="0" aria-label="第 ${k+1} 层，${n} 个${shapes[shape]}" aria-pressed="${selected}"
    data-act="mark${k}" stroke-width="${selected?3:1.6}">${pieces}${mark}</g>`
 }).join('')
 return `<div class="tower ${mono?'mono':''}">
   <div class="piece-key">${legend}</div>
   <svg class="tower-view" viewBox="0 0 270 ${q.answer*unit+112}" ${outline}>${layers}</svg>
   <div data-pinyin>从下往上点积木，每层只取一次高度。</div>
   <strong aria-live="polite">${item.marks.map(k=>q.layers[k].h).join(' ＋ ')}</strong>
  </div>`
}
