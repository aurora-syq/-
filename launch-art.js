'use strict';
(function(){
const $=id=>document.getElementById(id);
function build(){
 $('enterWorkbench').innerHTML=`<svg class="leaf-illustration" viewBox="0 0 1280 1280" aria-hidden="true" focusable="false"><image href="assets/watercolor-leaf.png" width="1280" height="1280"/><path class="leaf-hit" d="M 47 84 L 66 48 L 223 215 C 370 106 594 73 733 146 C 818 176 893 270 923 326 C 1045 390 1133 508 1138 652 C 1110 758 1176 847 1126 1014 C 1136 1090 1170 1161 1204 1214 C 1118 1180 1078 1117 1024 1102 C 878 1118 792 1108 719 1081 C 592 1108 518 1057 454 1000 C 312 979 249 901 208 816 C 134 765 91 639 99 546 C 90 406 160 294 204 241 Z"/></svg>`;
 const leaves=[
  ['oval',15,15,88,-22,.76],['ginkgo',28,27,143,24,.85],['oval',10,32,48,28,.54],
  ['slender',36,38,48,-22,.68],['oval',26,53,79,63,.67],['ginkgo',67,35,112,-48,.8],
  ['oval',75,56,99,7,.83],['ginkgo',87,72,145,34,.75],['oval',94,88,66,-12,.8],
  ['slender',68,82,68,42,.72],['oval',44,79,48,-52,.58],['ginkgo',84,41,54,-15,.52],
  ['oval',22,8,42,35,.47]
 ];
 $('cornerLeaves').innerHTML=leaves.map(([kind,x,y,size,angle,opacity],i)=>`<span class="botanical-leaf leaf-${i} ${kind}" style="--x:${x}%;--y:${y}%;--size:${size}px;--angle:${angle}deg;--alpha:${opacity};--delay:${-i*2.1}s;--duration:${18+i%4*3}s"><img src="assets/watercolor-${kind==='ginkgo'?'ginkgo':'leaf'}.png" alt="" draggable="false"></span>`).join('');
 $('energyHorizon').innerHTML=horizon();
 buildCharts();
}
function horizon(){
 const tower=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke-linejoin="round"><path d="M 0 0 L -7 28 L -15 82 L -32 160 M 0 0 L 7 28 L 15 82 L 32 160 M -8 28 H 8 M -13 62 H 13 M -17 94 H 17 M -24 128 H 24 M -32 160 H 32 M -8 28 L 13 62 L -17 94 L 24 128 L -32 160 M 8 28 L -13 62 L 17 94 L -24 128 L 32 160 M -7 26 L -40 43 H 40 L 7 26 M -13 62 L -52 81 H 52 L 13 62 M -40 43 V 52 M 40 43 V 52 M -52 81 V 90 M 52 81 V 90"/><path d="M -43 47 H -37 M -43 50 H -37 M 37 47 H 43 M 37 50 H 43 M -55 85 H -49 M -55 88 H -49 M 49 85 H 55 M 49 88 H 55" stroke-width=".8"/></g>`;
 const worker=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})" stroke-linecap="round"><path d="M -5 -23 Q -5 -30 0 -30 Q 5 -30 5 -23 Z" fill="#c5ae72" stroke="#9b9b7a" stroke-width=".6"/><path d="M -6 -23 H 6" fill="none" stroke="#a29e79" stroke-width="1.2"/><path d="M -3 -22 V -19 H 3 V -22" fill="#a9b7a6"/><path d="M -5 -19 Q 0 -21 5 -19 L 6 -7 Q 0 -5 -6 -7 Z" fill="#a6b49d"/><path d="M -3 -17 V -8 M 3 -17 V -8 M -5 -12 H 5" stroke="#e7e9ce" stroke-width="1.1"/><path d="M -5 -18 L -9 -8 M 5 -18 L 8 -10 M -3 -6 L -4 4 M 3 -6 L 4 4" fill="none" stroke="#82938d" stroke-width="2.4"/></g>`;
 return `<svg viewBox="0 0 600 240" aria-hidden="true"><defs><linearGradient id="fieldWash" x2="0" y2="1"><stop stop-color="#bdd1ba" stop-opacity=".26"/><stop offset="1" stop-color="#d8e4cb" stop-opacity="0"/></linearGradient><filter id="pencilGrain" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence baseFrequency=".045" numOctaves="2" seed="8" result="grain"/><feDisplacementMap in="SourceGraphic" in2="grain" scale=".65"/></filter></defs><path d="M 0 188 Q 80 175 142 186 T 304 183 T 460 187 T 600 179 V 240 H 0 Z" fill="url(#fieldWash)"/><g stroke="#819b95" stroke-width="1.1" opacity=".73" filter="url(#pencilGrain)">${tower(157,18,.96)}${tower(326,72,.62)}${tower(462,112,.37)}<g fill="none" stroke-width=".8" opacity=".74"><path d="M 0 55 Q 62 82 119 68 M 0 94 Q 56 121 107 104 M 195 68 Q 250 115 301 104 M 207 104 Q 254 139 294 128 M 351 104 Q 400 143 447 131 M 358 128 Q 403 156 443 145 M 477 131 Q 529 164 600 146 M 481 145 Q 542 181 600 163"/><path d="M 26 191 Q 101 186 173 191 T 310 188 M 337 189 Q 432 182 552 190" stroke-opacity=".42"/></g></g><g opacity=".76">${worker(268,188,.75)}${worker(291,186,.62)}</g><g stroke="#9fb69a" stroke-width=".8" fill="none" opacity=".3"><path d="M 72 196 l -3 -9 M 74 196 l 4 -7 M 217 193 l -3 -8 M 221 193 l 3 -6 M 359 192 l -2 -5"/></g></svg>`;
}
function buildCharts(){
 const rose=(cx,cy,offset)=>{let out='';for(let i=0;i<12;i++){const a=(i*30-90)*Math.PI/180,b=(i*30-64)*Math.PI/180,r=35+((i*17+offset)%41),p=[cx+Math.cos(a)*r,cy+Math.sin(a)*r],q=[cx+Math.cos(b)*r,cy+Math.sin(b)*r];out+=`<path d="M ${cx} ${cy} L ${p} A ${r} ${r} 0 0 1 ${q} Z" fill="${i%3===0?'#8cbdc6':'#8fc5ae'}" fill-opacity=".38" stroke="#74a99d" stroke-width="1"/>`;}return `<g>${out}<circle cx="${cx}" cy="${cy}" r="18" fill="#f3f9fa"/><circle cx="${cx}" cy="${cy}" r="82" fill="none" stroke="#8eb6b8" stroke-dasharray="2 7"/></g>`;};
 const line=(x,y,phase)=>{let points=[];for(let i=0;i<18;i++){const v=66-30*Math.sin(i*.43+phase)-14*Math.sin(i*.91+phase);points.push([i*16,v]);}return `<g transform="translate(${x} ${y})" fill="none" stroke="#8aafc8"><path d="M 0 0 V 130 H 286" opacity=".6"/><path d="M 0 35 H 286 M 0 75 H 286 M 0 110 H 286" stroke-dasharray="3 6" opacity=".35"/><path d="M 0 130 L ${points.map(p=>p.join(' ')).join(' L ')} L 272 130 Z" fill="#a2c8d9" fill-opacity=".14" stroke="none"/><polyline points="${points.map(p=>p.join(',')).join(' ')}" stroke-width="2"/><polyline points="${points.map(([px,py])=>[px,py*.7+28].join(',')).join(' ')}" stroke="#86bba8" stroke-width="1.3" stroke-dasharray="5 6"/>${points.filter((_,i)=>i%4===0).map(([px,py])=>`<circle cx="${px}" cy="${py}" r="2.5" fill="#8aafc8" stroke="none"/>`).join('')}</g>`;};
 const violin=(x,y)=>{let out='';for(let i=0;i<4;i++){const cx=i*57+22,w=17+i*2;out+=`<g transform="translate(${cx} 0)"><path d="M 0 0 C -3 12 ${-w} 20 ${-w} 38 C ${-w} 54 ${-w*.35} 58 ${-w*.45} 69 C ${-w*.5} 80 ${-w*1.1} 86 ${-w*1.1} 104 C ${-w*1.1} 123 -4 135 0 150 C 4 135 ${w*1.1} 123 ${w*1.1} 104 C ${w*1.1} 86 ${w*.5} 80 ${w*.45} 69 C ${w*.35} 58 ${w} 54 ${w} 38 C ${w} 20 3 12 0 0Z" fill="${i%2?'#a3c9be':'#b6c7db'}" fill-opacity=".34" stroke="#93b7bb"/><path d="M 0 19 V 131 M -5 72 H 5" fill="none" stroke="#7aa1ac"/><rect x="-3" y="49" width="6" height="49" fill="none" stroke="#7aa1ac"/></g>`;}return `<g transform="translate(${x} ${y})">${out}</g>`;};
 const bars=(x,y,phase)=>`<g transform="translate(${x} ${y})"><path d="M 0 0 V 125 H 235" fill="none" stroke="#9fbdc8"/>${Array.from({length:12},(_,i)=>{const h=15+Math.pow(Math.sin(i*.27+phase),2)*85;return `<rect x="${i*19+4}" y="${125-h}" width="10" height="${h}" rx="2" fill="${i%3?'#9ac5b5':'#aac6dd'}" fill-opacity=".5"/>`;}).join('')}</g>`;
 const scatter=(x,y,phase)=>{
  let dots='';for(let i=0;i<340;i++){const a=(Math.sin(i*127.1+phase)*43758.5453)%1,b=(Math.sin(i*311.7+phase)*17431.172)%1,u=Math.abs(a),v=Math.abs(b),px=24+u*227,py=141-(u*.64+v*.42)*119;dots+=`<circle cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="${i%9===0?2.7:1.65}" fill="${i%17===0?'#c49b6c':'#73aab9'}" opacity="${i%17===0?.7:.5}"/>`;}
  return `<g class="backdrop-scatter" transform="translate(${x} ${y})"><path d="M 0 0 V 153 H 285 M 0 48 H 285 M 0 100 H 285" fill="none" stroke="#9ab7c3" stroke-opacity=".56" stroke-width=".9"/>${dots}</g>`;
 };
 const heat=(x,y,phase)=>{
  let cells='';for(let d=0;d<31;d++)for(let h=0;h<24;h++){const sun=Math.max(0,Math.sin((h-6)*Math.PI/14)),q=Math.sin(d*.67+h*.45+phase),t=sun*(.45+.45*q);const fill=sun===0?'#c9d5d7':t>.58?'#d4b49c':t>.28?'#bccac0':'#d6e0d9';cells+=`<rect x="${h*10.8}" y="${d*4.8}" width="10" height="4.1" fill="${fill}" fill-opacity="${sun===0?.28:.65}"/>`;}
  return `<g class="backdrop-heatmap" transform="translate(${x} ${y})">${cells}<rect x="-.5" y="67" width="259" height="5" fill="none" stroke="#7aa9b7" stroke-width=".85" opacity=".65"/></g>`;
 };
 const tiles=[
  `${line(48,43,.5)}${violin(446,37)}${scatter(850,36,1)}${rose(1377,116,13)}`,
  `${heat(54,40,2)}${rose(609,116,21)}${violin(922,37)}${bars(1255,50,.6)}`,
  `${scatter(45,37,3)}${line(445,43,1.3)}${heat(851,40,4)}${bars(1245,50,1.2)}`
 ];
 $('chartRiver').innerHTML=tiles.map((content,i)=>{const svg=`<svg class="chart-tile" viewBox="0 0 1600 230" preserveAspectRatio="none" aria-hidden="true">${content}</svg>`;return `<div class="chart-lane lane-${i}"><div class="chart-track">${svg}${svg}</div></div>`;}).join('');
}
window.PVLaunchArt={build};
})();
