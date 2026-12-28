// ภาพของฉากครูอ๊อฟ (SVG เป็นข้อความคงที่ ไม่มีข้อมูลจากผู้ใช้)
export const KRU_MARKUP = `<svg class="man" viewBox="0 0 300 480" role="img" aria-label="ครูอ๊อฟติดปีก">
<defs>
 <radialGradient data-ks="skin" id="ks-skin" cx=".4" cy=".36" r=".72"><stop offset="0" stop-color="#eabd97"/><stop offset=".7" stop-color="#d5a37c"/><stop offset="1" stop-color="#bd8862"/></radialGradient>
 <linearGradient data-ks="suit" id="ks-suit" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#383a45"/><stop offset=".5" stop-color="#1f2028"/><stop offset="1" stop-color="#121318"/></linearGradient>
</defs>
<ellipse cx="150" cy="22" rx="46" ry="10" fill="none" stroke="#ffd23f" stroke-width="7"/><ellipse cx="150" cy="21" rx="46" ry="10" fill="none" stroke="#fff6c4" stroke-width="2.5"/>

<!-- ขา รองเท้า -->
<path d="M112 290H150L146 420Q146 432 132 432T118 420Z" fill="#1d1e26"/><path d="M150 290H188L182 420Q182 432 168 432T154 420Z" fill="#17181e"/>
<path d="M122 310l3 108" stroke="#40424e" stroke-width="5" stroke-linecap="round"/>
<path d="M117 428q15-6 30 0 4 6 3 14-2 8-20 8t-21-7q0-10 8-15zM153 428q15-6 30 0 8 5 8 15-3 7-21 7t-20-8q-1-8 3-14z" fill="#08080b"/>
<path d="M118 437q8-6 18-4M158 433q10-2 18 4" stroke="#55586a" stroke-width="3" fill="none" stroke-linecap="round"/>
<!-- แขนซ้าย -->
<path d="M116 170Q96 172 89 196L68 268q-2 12 9 15t15-8l22-64z" fill="url(#ks-suit)"/><path d="M93 205L80 258" stroke="#484b59" stroke-width="5" stroke-linecap="round"/>
<circle cx="77" cy="292" r="15" fill="url(#ks-skin)"/><path d="M84 284q8 4 7 12" stroke="#b4815c" stroke-width="2" fill="none" stroke-linecap="round"/>
<!-- คอ -->
<path d="M136 136h28v36q-14 12-28 0z" fill="#c8946e"/><path d="M136 146q14 12 28 0v8q-14 12-28 0z" fill="#a87452" opacity=".55"/>
<!-- สูท -->
<path d="M134 163Q108 166 99 182Q94 196 102 236Q106 266 104 292Q104 306 120 307Q150 312 180 307Q196 306 196 292Q194 266 198 236Q206 196 201 182Q192 166 166 163Z" fill="url(#ks-suit)"/>
<path d="M132 164L150 232 168 164Q150 174 132 164z" fill="#f6f6f3"/>
<path d="M143 171h14l-3 10 6 40-10 14-10-14 6-40z" fill="#14151a"/><path d="M148 184l-3 36" stroke="#4a4c58" stroke-width="2" stroke-linecap="round"/>
<path d="M135 160l15 11-13 13-9-19zM165 160l-15 11 13 13 9-19z" fill="#fff" stroke="#cfd2da" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M130 163L150 234Q134 214 116 182l10-5-6-9zM170 163L150 234Q166 214 184 182l-10-5 6-9z" fill="#2c2e39" stroke="#454856" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M112 204h19l-3 8h-13z" fill="#f4f4f2"/>
<circle cx="150" cy="248" r="4.5" fill="#484b59"/><circle cx="150" cy="272" r="4.5" fill="#484b59"/>
<path d="M112 270h22M166 270h22" stroke="#3b3d49" stroke-width="3" stroke-linecap="round"/>
<!-- หู หัว (หัวโกนแบบเดิม) -->
<ellipse cx="98" cy="102" rx="10" ry="13" fill="#d5a37c"/><ellipse cx="202" cy="102" rx="10" ry="13" fill="#c8946e"/>
<path d="M100 88Q100 36 150 36T200 88Q201 116 188 132Q174 150 150 150T112 132Q99 116 100 88Z" fill="url(#ks-skin)"/>
<path d="M100 92Q95 36 150 36T200 92Q190 74 174 69Q162 64 150 67Q138 64 126 69Q110 74 100 92Z" fill="#282022" opacity=".34"/>
<ellipse cx="130" cy="50" rx="18" ry="6" transform="rotate(-16 130 50)" fill="#fff" opacity=".32"/>
<!-- หน้า -->
<path d="M119 82q11-4 22-1M159 81q11-3 22 1" stroke="#1f1a1a" stroke-width="5" fill="none" stroke-linecap="round"/>
<ellipse cx="131" cy="99" rx="6.5" ry="8.5" fill="#17131a"/><ellipse cx="169" cy="99" rx="6.5" ry="8.5" fill="#17131a"/>
<circle cx="133.5" cy="95.5" r="2.6" fill="#fff"/><circle cx="171.5" cy="95.5" r="2.6" fill="#fff"/>
<path d="M151 103q5 12-4 14" stroke="#ab7650" stroke-width="3.2" fill="none" stroke-linecap="round"/>
<ellipse cx="116" cy="118" rx="10" ry="6" fill="#e0756c" opacity=".3"/><ellipse cx="184" cy="118" rx="10" ry="6" fill="#e0756c" opacity=".3"/>
<path data-ks="mouth" id="ks-mouth" fill="#5a2228" stroke="#5a2228" stroke-width="2.5" stroke-linejoin="round"/>
<!-- แขนขวา หมุนรอบหัวไหล่ -->
<g data-ks="arm" id="ks-arm">
 <path d="M188 168Q204 166 220 172L262 174Q268 184 262 194L220 196Q202 202 188 196Q176 182 188 168Z" fill="url(#ks-suit)"/>
 <path d="M204 176l48 4" stroke="#484b59" stroke-width="5" stroke-linecap="round"/>
 <rect x="260" y="175" width="7" height="18" rx="3" fill="#f4f4f2"/>
 <g stroke="url(#ks-skin)" stroke-linecap="round" fill="none" stroke-width="9"><path d="M278 176l9-17M287 179l17-11M290 186l19-1M286 192l17 9"/><path d="M272 191l5 16" stroke-width="10"/></g>
 <circle cx="278" cy="184" r="14" fill="url(#ks-skin)"/>
 <path d="M272 181q5 9 14 7" stroke="#b4815c" stroke-width="2" fill="none" stroke-linecap="round"/>
 <circle data-ks="hand" id="ks-hand" cx="290" cy="184" r="2" fill="none"/>
</g>
</svg>`

// ปีกขนนกซ้อน 3 ชั้น เรียงตามแนวกระดูกปีก
export function wingsMarkup(): string {
  const feather=(len: number,w: number,fill: string)=>'<path d="M0 0C'+w+' '+len*.18+' '+w*1.15+' '+len*.72+' '+w*.15+' '+len+'C'+(-w*.75)+' '+len*.86+' '+(-w)+' '+len*.3+' 0 0Z" fill="url(#ks-'+fill+')" stroke="#a9bfe6" stroke-width="1.2"/><path d="M0 4Q'+w*.2+' '+len*.5+' '+w*.12+' '+len*.93+'" stroke="#c3d3f0" stroke-width="1.4" fill="none"/>';
  const bone=(t: number): [number, number] =>{const u=1-t;return[u*u*0+2*u*t*130+t*t*345, u*u*0+2*u*t*-200+t*t*-105]};
  const layer=(n: number,l0: number,l1: number,w: number,dy: number,fill: string,spread: number)=>{let h='';for(let i=n-1;i>=0;i--){const t=i/(n-1),[x,y]=bone(t);h+='<g transform="translate('+x+' '+(y+dy)+') rotate('+(6-spread*Math.pow(t,1.5))+')">'+feather(l0+(l1-l0)*Math.sin(t*2.2),w,fill)+'</g>'}return h};
  const side=layer(17,95,235,19,6,'f1',98)+layer(15,62,135,17,0,'f2',80)+layer(14,36,70,14,-6,'f3',66)+'<path d="M0 0Q130-206 345-105" stroke="#fff" stroke-width="20" fill="none" stroke-linecap="round"/>';
  const g=(id: string,a: string,b: string)=>'<linearGradient id="ks-'+id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></linearGradient>';
  return '<defs>'+g('f1','#ffffff','#b9cff5')+g('f2','#ffffff','#d5e2fa')+g('f3','#ffffff','#fdf3d4')+'</defs><g class="wing r"><g transform="translate(470 230)">'+side+'</g></g><g class="wing"><g transform="translate(430 230) scale(-1 1)">'+side+'</g></g>';
}

export function sceneryMarkup(g: 'm3' | 'db'): string {
  const many=(n: number,f: (i: number) => string)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const sky = g==='m3' ? ['#4fa8f0','#d9f4ff'] : ['#5b6fd8','#ffd9a0'];
  const sun = g==='m3' ? [700,80] : [640,170];
  const cloud=(y: number,k: number,dur: number,delay: number)=>'<g class="cloud" style="animation-duration:'+dur+'s;animation-delay:-'+delay+'s"><g transform="translate(0 '+y+') scale('+k+')" fill="#fff" opacity=".85"><ellipse cx="60" cy="30" rx="62" ry="22"/><circle cx="40" cy="20" r="25"/><circle cx="80" cy="14" r="32"/></g></g>';
  const bird=(y: number,dur: number,delay: number)=>'<g class="bird" style="animation-duration:'+dur+'s;animation-delay:-'+delay+'s"><g transform="translate(0 '+y+')" stroke="'+(g==='m3'?'#2b3a67':'#fff')+'" stroke-width="3.5" fill="none" stroke-linecap="round"><path class="flapw" d="M-16 0Q-8-12 0 0Q8-12 16 0"/></g></g>';
  const tree=([x,y,k]: number[],i: number)=>'<g transform="translate('+x+' '+y+') scale('+k+')"><rect x="-9" y="0" width="18" height="90" fill="#7a4f2a"/><g class="sway" style="animation-delay:-'+i*.7+'s"><circle r="55" fill="#2e8b57"/><circle cx="-35" cy="22" r="36" fill="#38a169"/><circle cx="36" cy="20" r="38" fill="#276749"/><circle cx="-12" cy="-20" r="20" fill="#48bb78" opacity=".7"/></g></g>';
  const trees=[[40,330,1.1],[130,300,.8],[690,310,1],[770,340,1.2],[560,285,.6]].map((t,i)=>tree(t,i)).join('');
  const butterfly=(x: number,y: number,c: string,dur: number)=>'<g class="flut" style="animation-duration:'+dur+'s"><g transform="translate('+x+' '+y+')"><g class="bfly" fill="'+c+'"><ellipse cx="-7" cy="-5" rx="8" ry="6"/><ellipse cx="7" cy="-5" rx="8" ry="6"/></g><rect x="-1.5" y="-10" width="3" height="13" rx="1.5" fill="#333"/></g></g>';
  const leaves=many(7,i=>'<g transform="translate('+(60+i*117)%800+' '+(250+(i%3)*30)+')"><path class="leaf" style="animation-duration:'+(4+i%3)+'s;animation-delay:-'+i*.9+'s" d="M0 0q10-10 18 0q-8 10-18 0z" fill="'+(i%2?'#8bd17c':'#f2c14e')+'"/></g>');
  const flowers=many(16,i=>{const x=(i*173+30)%800,y=425+(i*29)%65;return '<g class="sway" style="animation-delay:-'+i*.4+'s"><path d="M'+x+' '+y+'v16" stroke="#2f7a3f" stroke-width="3"/><circle cx="'+x+'" cy="'+y+'" r="6" fill="'+['#fff','#ffd43b','#ff8fab'][i%3]+'"/><circle cx="'+x+'" cy="'+y+'" r="2.5" fill="#f08c00"/></g>'});
  const rice=many(70,i=>{const x=(i*97)%800,y=400+(i*37)%95;return '<path class="sway" style="animation-duration:2.4s;animation-delay:-'+(x/260).toFixed(2)+'s" d="M'+x+' '+y+'q-4-16-10-20M'+x+' '+y+'v-24M'+x+' '+y+'q4-16 10-20" stroke="#4d8c2a" stroke-width="3" fill="none"/>'});
  const hut='<g transform="translate(470 318)"><path d="M6 30v26M62 30v26" stroke="#6b4423" stroke-width="6"/><rect x="6" y="6" width="56" height="30" fill="#a9713f"/><path d="M-10 10L34-24 78 10z" fill="#d9a441"/><rect x="26" y="14" width="16" height="22" fill="#5c3a1e"/></g>';
  const water='<path d="M0 372Q200 352 420 374T800 366v24Q600 402 400 390T0 394z" fill="#8fd3f4" opacity=".75"/>'+many(9,i=>'<path class="flut" style="animation-duration:'+(2+i%3)+'s" d="M'+(i*92+10)+' '+(378+i%2*8)+'h22" stroke="#fff" stroke-width="2" opacity=".6"/>');
  return '<defs><linearGradient id="ks-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+sky[0]+'"/><stop offset=".75" stop-color="'+sky[1]+'"/></linearGradient></defs><rect width="800" height="500" fill="url(#ks-sky)"/>'
  +'<g transform="translate('+sun.join(' ')+')"><g class="rays" fill="#fff" opacity=".22">'+many(12,i=>'<path d="M0 0L-12-140H12z" transform="rotate('+i*30+')"/>')+'</g><circle r="44" fill="#ffe27a"/></g>'
  +cloud(40,1,55,8)+cloud(130,.65,75,45)+cloud(90,.45,95,80)
  +bird(70,18,3)+bird(96,19,4)+bird(150,26,17)
  +'<path d="M0 340Q170 250 370 340T800 320V500H0z" fill="'+(g==='m3'?'#57b36a':'#8fbf5a')+'"/>'+(g==='m3'?trees:hut)
  +'<path d="M0 400Q260 360 520 405T800 390V500H0z" fill="'+(g==='m3'?'#3f9b56':'#c9d65c')+'"/>'
  +(g==='m3'? flowers+leaves+butterfly(300,330,'#ff8fab',3.2)+butterfly(520,260,'#ffd43b',4.1) : water+rice+butterfly(250,350,'#74c0fc',2.6)+butterfly(610,300,'#ffa94d',3.4));
}
