'use strict';
const $ = id => document.getElementById(id), E = PVEngine;
const COLORS=['#18966e','#167cce','#8551cf','#e87923','#009f9e','#b88b0b','#4d60d4','#ce4888','#5b9d26','#bd574b','#287fa1','#9d5cbd'];
const S={year:2020,ringPage:0,site:2,month:'all',day:'2020-08-14',heatMonth:8,threshold:.25,slots:4,budget:3,page:0,selected:null,hover:57,zoom:[0,95],bin:null};
let ready=false, annual={}, candidates=[], scatterPoints=[], heatCells=[], boxGroups=[], scopeStats={}, resizeTimer;
const fmt=(v,d=1)=>v===null||!Number.isFinite(v)?'—':v.toLocaleString('zh-CN',{maximumFractionDigits:d});
const CATALOG=new Map();
const letter=id=>{let out='';for(let n=+id;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;};
const siteColor=id=>COLORS[(id-1)%COLORS.length],color=()=>siteColor(S.site),data=()=>PV_DATA[S.site];
const escapeHTML=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const siteName=id=>PV_DATA[id]?.summary.name||`电站 ${id}`;
const shortName=id=>{const n=siteName(id);return n.length>12?n.slice(0,11)+'…':n;};
const range=m=>E.range(m,S.year),stamp=i=>E.stamp(i,S.year);
const dayIndex=d=>(Date.parse(d+'T00:00:00Z')-Date.UTC(S.year,0,1))/900000;
const scopeLabel=()=>S.month==='all'?`${S.year} 全年`:`${S.year} 年 ${S.month} 月`;
const sum=(arr,key)=>arr.reduce((a,b)=>a+b[key],0);
const valid=v=>v!==null&&Number.isFinite(v);
function tip(e,html){const t=$('tooltip');t.innerHTML=html;t.hidden=false;t.style.left=Math.max(8,Math.min(innerWidth-t.offsetWidth-8,e.clientX+13))+'px';t.style.top=Math.max(8,Math.min(innerHeight-t.offsetHeight-8,e.clientY+13))+'px';}
function hideTip(){$('tooltip').hidden=true;}
function metricsFor(rows,start,end){let eligible=0,daylight=0,power=0;for(let i=start;i<end;i++){const r=rows[i];if(r[7])eligible++;if(valid(r[1])&&r[1]>=200)daylight++;if(valid(r[0]))power++;}return {eligible,daylight,power,coverage:daylight?eligible/daylight:null};}
function rebuild(){
 annual={};
 for(const summary of PV_SUMMARY){const rows=PV_DATA[summary.id].rows,events=E.events(rows,S.threshold,S.slots),months=[];
  for(let m=1;m<=12;m++){const [a,b]=range(String(m)),es=E.events(rows,S.threshold,S.slots,a,b),ms=metricsFor(rows,a,b);months.push({...ms,events:es,hours:sum(es,'count')*.25,gap:sum(es,'gap')});}
  annual[summary.id]={events,months};
 }
}
function currentEvents(t=S.threshold){const [a,b]=range(S.month);return E.events(data().rows,t,S.slots,a,b);}
function selectEventForDay(){const a=dayIndex(S.day);S.selected=candidates.find(e=>e.start<a+96&&e.end>=a)||null;}
function refresh(recalculate=false){
 if(!ready)return;if(recalculate)rebuild();
 candidates=currentEvents().sort((a,b)=>b.gap-a.gap);S.page=Math.min(S.page,Math.max(0,Math.ceil(candidates.length/4)-1));
 if(!S.selected||!candidates.some(e=>e.start===S.selected.start&&e.end===S.selected.end))selectEventForDay();
 else S.selected=candidates.find(e=>e.start===S.selected.start&&e.end===S.selected.end);
 const [a,b]=range(S.month);scopeStats=metricsFor(data().rows,a,b);
 document.documentElement.style.setProperty('--site',color());
 $('month').value=S.month;$('date').value=S.day;$('heatMonth').value=S.heatMonth;
 $('threshold').value=S.threshold*100;$('thresholdValue').textContent=Math.round(S.threshold*100)+'%';$('duration').value=S.slots;$('budget').value=S.budget;
 renderMeta();
 $('status').textContent=`${PV_SUMMARY.length} 站数据已就绪 · ${fmt(PV_SUMMARY.reduce((n,d)=>n+d.rows,0),0)} 条来源记录 · ${shortName(S.site)}`;$('status').title=siteName(S.site);
 $('selectionTrail').textContent=`${letter(S.site)} 站 → ${scopeLabel()} → ${S.day} · 连续 ≥ ${S.slots*15} 分钟`;
 document.querySelectorAll('.site-tag').forEach(el=>el.textContent=`${letter(S.site)} 站`);
 renderRadial();renderStation();renderQueue();renderTimeline();drawCharts();window.PVNavigation?.onRefresh();
}
function chooseSite(id){S.site=+id;S.ringPage=Math.floor(PV_SUMMARY.findIndex(s=>s.id===S.site)/12);S.selected=null;S.page=0;S.bin=null;S.zoom=[0,95];hideTip();refresh();}
function chooseMonth(m,site=S.site){S.site=+site;S.ringPage=Math.floor(PV_SUMMARY.findIndex(s=>s.id===S.site)/12);S.month=String(m);S.selected=null;S.page=0;S.bin=null;S.zoom=[0,95];
 if(S.month!=='all'){S.heatMonth=+m;const last=new Date(Date.UTC(S.year,+m,0)).getUTCDate();S.day=`${S.year}-${String(m).padStart(2,'0')}-${String(Math.min(+S.day.slice(8),last)).padStart(2,'0')}`;}
 hideTip();refresh();}
function chooseDay(day,hover=null){if(day<`${S.year}-01-01`||day>`${S.year}-12-31`||!/^\d{4}-\d{2}-\d{2}$/.test(day)){$('date').value=S.day;return;}
 S.day=day;S.heatMonth=+day.slice(5,7);if(S.month!=='all')S.month=String(S.heatMonth);S.selected=null;S.zoom=[0,95];S.hover=hover===null?48:hover;S.page=0;hideTip();refresh();}
function chooseEvent(start){const e=candidates.find(x=>x.start===+start);if(!e)return;S.selected=e;S.day=stamp(e.start).slice(0,10);S.heatMonth=+S.day.slice(5,7);S.hover=e.start-dayIndex(S.day);S.zoom=[0,95];refresh();}
function polar(r,a){const t=a*Math.PI/180;return [320+r*Math.cos(t),255+r*Math.sin(t)];}
function arc(r,a,b){const p=polar(r,a),q=polar(r,b);return `M ${p[0]} ${p[1]} A ${r} ${r} 0 ${b-a>180?1:0} 1 ${q[0]} ${q[1]}`;}
function wedge(r1,r2,a,b){const p=polar(r1,a),q=polar(r2,a),s=polar(r2,b),t=polar(r1,b);return `M ${p} L ${q} A ${r2} ${r2} 0 0 1 ${s} L ${t} A ${r1} ${r1} 0 0 0 ${p} Z`;}
function renderRadial(){
 if(window.PVNavigation?.isSingleStation()){window.PVNavigation.renderSingleRadial();return;}
 const visible=PV_SUMMARY.slice(S.ringPage*12,S.ringPage*12+12),count=visible.length,span=Math.min(78,360/count*.88);
 let svg='<svg viewBox="0 0 640 540" role="group" aria-label="站群全年概览，点击节点选择电站"><defs><radialGradient id="hubTint"><stop stop-color="#f0f8ff"/><stop offset="1" stop-color="#f8fbff"/></radialGradient></defs><circle cx="320" cy="255" r="193" fill="none" stroke="#b9d5e7" stroke-dasharray="2 6"/><circle class="orbit-flow" cx="320" cy="255" r="101" fill="none" stroke="#6daef4" stroke-width="1.5" stroke-dasharray="45 590"/><circle cx="320" cy="255" r="109" fill="url(#hubTint)" stroke="#dbeaf4"/>';
 visible.forEach((s,k)=>{const id=s.id,a=-90+k*360/count,c=siteColor(id),active=id===S.site,coverage=s.daylight?s.coverage:null;
 svg+=`<g opacity="${active?1:.88}"><path class="sector" data-site="${id}" d="${wedge(111,142,a-span/2,a+span/2)}" fill="${c}" fill-opacity="${active?.2:.08}"/><path d="${arc(121,a-span/2,a+span/2)}" fill="none" stroke="#e3e9f1" stroke-width="8"/>`;
 if(coverage>0)svg+=`<path d="${arc(121,a-span/2,a-span/2+span*coverage)}" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round" pointer-events="none"/>`;
 annual[id].months.forEach((m,j)=>{const start=a-span/2+j*span/12,ratio=m.eligible?m.hours/(m.eligible*.25):null,selected=active&&S.month===String(j+1);svg+=`<path class="month-bar" data-site="${id}" data-month="${j+1}" d="${wedge(146,146+Math.max(2,(ratio||0)*40),start+.2,start+span/12-.2)}" fill="${ratio===null?'#b9c5d1':c}" ${selected?'stroke="#253b5b" stroke-width="1.5"':''}/><path class="month-hit" data-site="${id}" data-month="${j+1}" d="${wedge(146,189,start+.1,start+span/12-.1)}" fill="transparent" style="cursor:pointer"/>`;});
 const p=polar(193,a),q=polar(201,a),n=polar(212,a),label=polar(246,a),tag=polar(133,a);label[0]+=Math.cos(a*Math.PI/180)*9;
 svg+=`<path d="M ${p} L ${q}" stroke="${c}"/><text x="${tag[0]}" y="${tag[1]+4}" text-anchor="middle" fill="${c}" font-size="11" pointer-events="none">${coverage===null?'不足':fmt(coverage*100,0)+'%'}</text><g class="node" role="button" tabindex="0" data-site="${id}" aria-label="选择${escapeHTML(siteName(id))}，${s.capacity} MW" aria-pressed="${active}"><circle cx="${n[0]}" cy="${n[1]}" r="${active?19:16}" fill="${active?c:'#fff'}" stroke="${c}" stroke-width="${active?2.5:1.5}"/><text x="${n[0]}" y="${n[1]+5}" text-anchor="middle" font-size="15" font-weight="600" fill="${active?'white':c}">${letter(id)}</text><title>${escapeHTML(siteName(id))} · ${s.capacity} MW</title></g><text x="${label[0]}" y="${label[1]+4}" text-anchor="middle" font-size="12" fill="${c}">${fmt(s.capacity,1)} MW</text></g>`;
 });
 svg+=`<text x="320" y="201" text-anchor="middle" fill="#657e97" font-size="13">当前分析站点</text><text x="320" y="246" text-anchor="middle" fill="${color()}" font-size="42" font-weight="600">${letter(S.site)}</text><text x="320" y="268" text-anchor="middle" fill="#496782" font-size="13">${escapeHTML(shortName(S.site))}</text><text x="320" y="290" text-anchor="middle" fill="#75899e" font-size="12">${scopeLabel()} · ${data().summary.capacity} MW</text><text x="320" y="320" text-anchor="middle" fill="#24466b" font-size="23">${scopeStats.eligible?fmt(candidates.length,0)+' 起':'无法评估'}</text><text x="320" y="340" text-anchor="middle" fill="#7d90a5" font-size="12">${scopeStats.eligible?'候选复核事件':'请先检查关键数据'}</text></svg>`;
 $('radial').innerHTML=svg;
 $('radial').querySelectorAll('[data-site]').forEach(el=>{el.onclick=()=>el.dataset.month?chooseMonth(el.dataset.month,el.dataset.site):chooseSite(el.dataset.site);if(el.classList.contains('node'))el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseSite(el.dataset.site);}};el.onmousemove=e=>{const id=+el.dataset.site,m=el.dataset.month?annual[id].months[+el.dataset.month-1]:null;tip(e,m?`${escapeHTML(siteName(id))} · ${el.dataset.month} 月<br>候选 ${fmt(m.hours)} 小时 / 可分析 ${fmt(m.eligible*.25)} 小时<br>占比 ${m.eligible?fmt(m.hours/(m.eligible*.25)*100)+'%':'无参考'}<br>点击选择站点与月份`:`${escapeHTML(siteName(id))} · ${PV_DATA[id].summary.capacity} MW<br>全年候选 ${annual[id].events.length} 起<br>参考覆盖 ${PV_DATA[id].summary.daylight?fmt(PV_DATA[id].summary.coverage*100)+'%':'不足'}`);};el.onmouseleave=hideTip;});
}
function explanation(){
 if(!scopeStats.eligible)return '当前范围没有满足参考条件的时点，无法判断低出力事件。建议先检查辐照、功率测量和数据完整性。';
 const e=S.selected;if(!e)return `${S.day} 没有满足当前规则的候选事件。可点击右侧队列选择事件，或在热力图中查看其他日期。`;
 return `${stamp(e.start)}—${stamp(e.end).slice(11)}，连续 ${e.count*15} 分钟低于参考至少 ${Math.round(S.threshold*100)}%。平均实测 ${fmt(e.power/e.count)} MW，参考 ${fmt(e.reference/e.count)} MW，估计差额 ${fmt(e.gap)} MWh。每个参考组至少 ${e.minSamples} 条历史样本。建议先核对调度指令，再查设备告警、测量与检修记录。`;
}
function renderStation(){
 $('stationTitle').textContent=`${letter(S.site)} · ${siteName(S.site)}`;$('stationTitle').title=siteName(S.site);$('capacity').textContent=data().summary.capacity+' MW';
 const metric=(label,value,unit)=>`<div class="metric"><span>${label}</span><strong>${value}<small>${unit}</small></strong></div>`;
 $('metrics').innerHTML=metric('候选复核事件',scopeStats.eligible?fmt(candidates.length,0):'—','起')+metric('累计估计差额',scopeStats.eligible?fmt(sum(candidates,'gap'),0):'—','MWh')+metric('候选时长',scopeStats.eligible?fmt(sum(candidates,'count')*.25):'—','小时')+metric('参考覆盖率',scopeStats.coverage===null?'—':fmt(scopeStats.coverage*100),'%');
 $('coverageText').textContent=`${scopeLabel()} · 可分析 ${fmt(scopeStats.eligible*.25)} 小时。覆盖率分母为辐照 ≥ 200 W/m² 的时点。${!scopeStats.eligible?'当前参考不足，零事件不代表正常。':''}${data().summary.imported?' 来源：用户导入。':''}`;
 if(S.site===3&&S.year===2020&&!data().summary.imported)$('coverageText').textContent+=' C 站辐照字段存在已知异常，当前模型无法评估。';
 const e=S.selected;
 $('evidence').innerHTML=e?`<b>首末采样 ${stamp(e.start)}—${stamp(e.end).slice(11)}</b><br>连续 ${e.count*15} 分钟偏低，平均实测 ${fmt(e.power/e.count)} / 参考 ${fmt(e.reference/e.count)} MW。<br>估计差额 <strong>${fmt(e.gap)} MWh</strong> · 参考组最少 ${e.minSamples} 条。`:explanation();
 const c25=currentEvents(.25),c35=currentEvents(.35);
 $('compare').textContent=`阈值比较 25% → 35%：${c25.length} → ${c35.length} 起，${fmt(sum(c25,'count')*.25)} → ${fmt(sum(c35,'count')*.25)} 小时。连续片段拆分会影响事件数。`;
}
function renderQueue(){
 $('eventList').innerHTML=candidates.length?candidates.slice(S.page*4,S.page*4+4).map((e,j)=>{const rank=S.page*4+j;return `<button class="event ${S.selected&&e.start===S.selected.start?'active':''}" data-start="${e.start}" aria-label="查看 ${stamp(e.start)} 事件"><span class="rank ${rank<S.budget?'priority':''}">${rank+1}</span><span class="event-title">${stamp(e.start).slice(5)}<small>${e.count*15} 分钟 · ${rank<S.budget?'本次优先复核':'候补'}</small></span><span class="event-value">${fmt(e.gap)}<small>MWh 估计差额</small></span></button>`;}).join(''):'<div class="empty">'+(!scopeStats.eligible?'参考数据不足<br>请先检查数据可用性':'当前范围与规则下无候选事件')+'</div>';
 $('eventList').querySelectorAll('.event').forEach(el=>el.onclick=()=>chooseEvent(el.dataset.start));
 const pages=Math.max(1,Math.ceil(candidates.length/4));$('pagination').innerHTML=`<button id="queuePrev" ${S.page===0?'disabled':''}>上一页</button><span>${S.page+1} / ${pages} 页 · 共 ${candidates.length} 起</span><button id="queueNext" ${S.page+1>=pages?'disabled':''}>下一页</button>`;
 $('queuePrev').onclick=()=>{S.page--;renderQueue();};$('queueNext').onclick=()=>{S.page++;renderQueue();};
}
function renderTimeline(){const months=annual[S.site].months,max=Math.max(1,...months.map(m=>m.hours));
 $('timelineStat').textContent=`全年可分析 ${fmt(sum(months,'eligible')*.25)} 小时 · 当前阈值 ${Math.round(S.threshold*100)}%`;
 $('monthTimeline').innerHTML=months.map((m,j)=>`<button class="month-column ${S.month===String(j+1)?'selected':''}" data-month="${j+1}" aria-label="选择 ${j+1} 月，候选时长 ${fmt(m.hours)} 小时" title="${j+1} 月 · 候选 ${m.events.length} 起 / ${fmt(m.hours)} 小时 · 可分析 ${fmt(m.eligible*.25)} 小时"><small>${m.eligible?fmt(m.hours):'无参考'}</small><div class="bar-area"><i style="height:${m.hours/max*44}px;${!m.eligible?'background:#cbd5da':''}"></i></div><span>${j+1} 月</span></button>`).join('');
 $('monthTimeline').querySelectorAll('button').forEach(el=>el.onclick=()=>chooseMonth(el.dataset.month));
}
function canvas(id){const el=$(id),w=el.clientWidth,h=+(el.dataset.logicalHeight||el.getAttribute('height')),dpr=Math.min(devicePixelRatio||1,2);el.dataset.logicalHeight=h;el.style.height=h+'px';el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);const ctx=el.getContext('2d');ctx.scale(dpr,dpr);ctx.font='12px "Segoe UI","Microsoft YaHei",sans-serif';return {el,ctx,w,h,l:43,r:10,t:21,b:29};}
function axes(c,max,unit,steps=3){const {ctx,w,h,l,r,t,b}=c;ctx.lineWidth=1;ctx.textAlign='right';for(let k=0;k<=steps;k++){const y=t+(h-t-b)*k/steps;ctx.strokeStyle='#eaf0f2';ctx.beginPath();ctx.moveTo(l,y);ctx.lineTo(w-r,y);ctx.stroke();ctx.fillStyle='#607b92';ctx.fillText(fmt(max*(1-k/steps),0),l-6,y+3);}ctx.textAlign='left';ctx.fillStyle='#607b92';ctx.font='12px "Segoe UI",sans-serif';ctx.fillText(unit,3,9);}
function scatter(){const c=canvas('scatter'),{ctx,w,h,l,r,t,b}=c;axes(c,120,'% 容量');const [a,z]=range(S.month),rows=data().rows,cap=data().summary.capacity;const points=[];
 for(let i=a;i<z;i++){const v=rows[i];if(valid(v[0])&&valid(v[1])&&v[1]>=200)points.push({i,v});}
 const start=dayIndex(S.day),stride=Math.max(1,Math.ceil(points.length/1600));scatterPoints=[];
 points.forEach((p,j)=>{const isDay=p.i>=start&&p.i<start+96;if(j%stride&&!isDay)return;const x=l+(w-l-r)*p.v[1]/1500,y=t+(h-t-b)*(1-p.v[0]/cap/1.2),inBin=!S.bin||(p.v[1]>=S.bin[0]&&p.v[1]<S.bin[1]);ctx.fillStyle=isDay?'#ca8a4e':inBin?color()+'60':color()+'12';ctx.beginPath();ctx.arc(x,y,isDay?2.7:1.7,0,Math.PI*2);ctx.fill();scatterPoints.push({...p,x,y});});
 ctx.fillStyle='#607b92';ctx.fillText('0',l,h-7);ctx.fillText('750',l+(w-l-r)/2-8,h-7);ctx.textAlign='right';ctx.fillText('1500 W/m²',w-r,h-7);ctx.textAlign='left';
 $('scatterNote').textContent=`${scopeLabel()} · ${fmt(points.length,0)} 个白天观测，绘制 ${fmt(scatterPoints.length,0)} 点。出力已按容量归一化。`;
 const nearest=e=>{let best=null,dist=100;for(const p of scatterPoints){const d=(p.x-e.offsetX)**2+(p.y-e.offsetY)**2;if(d<dist){dist=d;best=p;}}return best;};
 c.el.onmousemove=e=>{const p=nearest(e);if(!p){hideTip();return;}tip(e,`${letter(S.site)} 站 · ${stamp(p.i)}<br>辐照 ${fmt(p.v[1])} W/m²<br>实测 ${fmt(p.v[0])} MW / ${fmt(p.v[0]/cap*100)}% 容量<br>点击查看当天回放`);};c.el.onmouseleave=hideTip;
 c.el.onclick=e=>{const p=nearest(e);if(p)chooseDay(stamp(p.i).slice(0,10),p.i%96);};
}
function heatmap(){const c=canvas('heatmap'),{ctx,w,h}=c,l=28,t=8,b=25,r=3,m=S.heatMonth,days=new Date(Date.UTC(S.year,m,0)).getUTCDate(),cw=(w-l-r)/24,ch=(h-t-b)/days,rows=data().rows,first=range(String(m))[0],chosen=+S.day.slice(8);heatCells=[];
 for(let d=1;d<=days;d++)for(let hour=0;hour<24;hour++){let n=0,total=0;for(let k=0;k<4;k++){const v=rows[first+(d-1)*96+hour*4+k];if(v[7]){n++;total+=Math.max(0,(v[3]-v[0])/v[3]);}}
 const val=n?total/n:null,x=l+hour*cw,y=t+(d-1)*ch;ctx.fillStyle=val===null?'#edf0f2':heatColor(val);ctx.fillRect(x+.5,y+.5,cw-1,ch-1);heatCells.push({x,y,w:cw,h:ch,d,hour,val,n});}
 ctx.fillStyle='#607b92';ctx.font='12px "Segoe UI",sans-serif';ctx.textAlign='right';[1,5,10,15,20,25,days].forEach(d=>ctx.fillText(String(d),l-5,t+(d-.4)*ch));ctx.textAlign='center';[0,6,12,18,23].forEach(hour=>ctx.fillText(String(hour).padStart(2,'0'),l+(hour+.5)*cw,h-5));ctx.textAlign='left';
 if(+S.day.slice(5,7)===m){ctx.strokeStyle=color();ctx.lineWidth=1.2;ctx.strokeRect(l+.5,t+(chosen-1)*ch+.5,w-l-r-1,ch-1);}
 const hit=e=>heatCells.find(q=>e.offsetX>=q.x&&e.offsetX<q.x+q.w&&e.offsetY>=q.y&&e.offsetY<q.y+q.h);
 c.el.onmousemove=e=>{const q=hit(e);if(!q)return hideTip();tip(e,`${S.year}-${String(m).padStart(2,'0')}-${String(q.d).padStart(2,'0')} ${String(q.hour).padStart(2,'0')}:00<br>${q.val===null?'无可用参考':`平均低于参考 ${fmt(q.val*100)}% · ${q.n} 个可分析时段`}<br>点击定位日内回放`);};c.el.onmouseleave=hideTip;
 c.el.onclick=e=>{const q=hit(e);if(q)chooseDay(`${S.year}-${String(m).padStart(2,'0')}-${String(q.d).padStart(2,'0')}`,q.hour*4);};
}
function heatColor(value){const v=Math.max(0,Math.min(1,value)),a=[220,242,238],b=[234,107,46];return `rgb(${a.map((x,i)=>Math.round(x+(b[i]-x)*v)).join(',')})`;}
function quantile(v,q){const p=(v.length-1)*q,a=Math.floor(p),f=p-a;return v[a]+((v[a+1]??v[a])-v[a])*f;}
function boxes(){const c=canvas('boxes'),{ctx,w,h,l,r,t,b}=c;axes(c,120,'% 容量',2);const ranges=[[200,400],[400,600],[600,800],[800,1000],[1000,1500]],rows=data().rows,[a,z]=range(S.month),cap=data().summary.capacity,cw=(w-l-r)/5;boxGroups=[];
 ranges.forEach((range,j)=>{const points=[];for(let i=a;i<z;i++){const v=rows[i];if(valid(v[0])&&valid(v[1])&&v[1]>=range[0]&&v[1]<range[1])points.push({value:v[0]/cap*100,i});}points.sort((x,y)=>x.value-y.value);const v=points.map(p=>p.value),x=l+(j+.5)*cw,Y=q=>t+(h-t-b)*(1-q/120);ctx.textAlign='center';ctx.font='11px "Segoe UI",sans-serif';ctx.fillStyle='#607b92';ctx.fillText(`${range[0]}–`,x,h-16);ctx.fillText(String(range[1]),x,h-2);if(!v.length)return;
 const q=[.1,.25,.5,.75,.9].map(p=>quantile(v,p));ctx.strokeStyle=color();ctx.fillStyle=color()+'30';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x,Y(q[0]));ctx.lineTo(x,Y(q[4]));ctx.moveTo(x-6,Y(q[0]));ctx.lineTo(x+6,Y(q[0]));ctx.moveTo(x-6,Y(q[4]));ctx.lineTo(x+6,Y(q[4]));ctx.stroke();ctx.fillRect(x-9,Y(q[3]),18,Math.max(1,Y(q[1])-Y(q[3])));ctx.strokeRect(x-9,Y(q[3]),18,Math.max(1,Y(q[1])-Y(q[3])));ctx.beginPath();ctx.moveTo(x-9,Y(q[2]));ctx.lineTo(x+9,Y(q[2]));ctx.stroke();boxGroups.push({x,range,q,n:v.length,i:points[Math.floor((points.length-1)/2)].i});});ctx.textAlign='left';
 $('boxNote').textContent=S.bin?`当前突出 ${S.bin[0]}—${S.bin[1]} W/m²，回放该组中位附近的真实样本日。`:'辐照分组 / W/m² · 点击箱体查看中位附近样本日。';
 const hit=e=>boxGroups.find(p=>Math.abs(p.x-e.offsetX)<cw/2&&e.offsetY>=t&&e.offsetY<h-b);
 c.el.onmousemove=e=>{const q=hit(e);if(!q)return hideTip();tip(e,`${q.range[0]}—${q.range[1]} W/m²<br>${fmt(q.n,0)} 个有效观测<br>归一化出力中位数 ${fmt(q.q[2])}%<br>25%—75% 分位 ${fmt(q.q[1])}%—${fmt(q.q[3])}%`);};c.el.onmouseleave=hideTip;
 c.el.onclick=e=>{const q=hit(e);if(q){S.bin=q.range;chooseDay(stamp(q.i).slice(0,10),q.i%96);}};
}
function drawReplay(){const start=dayIndex(S.day),rows=data().rows.slice(start,start+96);if(rows.length!==96)return;const lo=S.zoom[0],hi=S.zoom[1];
 for(const id of ['powerChart','weatherChart']){const c=canvas(id),{ctx,w,h,l,r,t,b}=c,isPower=id==='powerChart',max=isPower?data().summary.capacity*1.2:1500;axes(c,max,isPower?'MW':'W/m²',isPower?3:2);const X=i=>l+(w-l-r)*(i-lo)/(hi-lo),Y=v=>t+(h-t-b)*(1-v/max);
 ctx.save();ctx.beginPath();ctx.rect(l,t,w-l-r,h-t-b);ctx.clip();
 if(S.selected){const begin=Math.max(lo,S.selected.start-start),end=Math.min(hi,S.selected.end-start+1);if(end>begin){ctx.fillStyle=color()+'13';ctx.fillRect(X(begin),t,X(end)-X(begin),h-t-b);}}
 const series=isPower?[[3,'#e87923'],[0,color()]]:[[1,'#b18b14']];
 series.forEach(([col,cvalue])=>{ctx.strokeStyle=cvalue;ctx.lineWidth=1.7;ctx.setLineDash(col===3?[4,3]:[]);ctx.beginPath();let ongoing=false;for(let i=lo;i<=hi;i++){const v=rows[i],value=col===3&&!v[7]?null:v[col];if(!valid(value)){ongoing=false;continue;}if(ongoing)ctx.lineTo(X(i),Y(value));else ctx.moveTo(X(i),Y(value));ongoing=true;}ctx.stroke();ctx.setLineDash([]);});
 if(S.hover>=lo&&S.hover<=hi){const x=X(S.hover);ctx.strokeStyle='#8fa3ad';ctx.setLineDash([3,3]);ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,t);ctx.lineTo(x,h-b);ctx.stroke();ctx.setLineDash([]);series.forEach(([col,cvalue])=>{const v=rows[S.hover];if(valid(v[col])&&(col!==3||v[7])){ctx.fillStyle=cvalue;ctx.beginPath();ctx.arc(x,Y(v[col]),3,0,Math.PI*2);ctx.fill();}});}
 ctx.restore();ctx.fillStyle='#607b92';ctx.font='12px "Segoe UI",sans-serif';[0,.25,.5,.75,1].forEach(f=>{const i=Math.round(lo+(hi-lo)*f),label=`${String(Math.floor(i/4)).padStart(2,'0')}:${String(i%4*15).padStart(2,'0')}`;ctx.textAlign=f===0?'left':f===1?'right':'center';ctx.fillText(label,X(i),h-6);});ctx.textAlign='left';
 const slot=e=>Math.max(lo,Math.min(hi,Math.round(lo+(e.offsetX-l)/(w-l-r)*(hi-lo))));
 c.el.onpointermove=e=>{S.hover=slot(e);drawReplay();};
 if(isPower){c.el.onpointerdown=e=>{c.el.dataset.drag=slot(e);c.el.setPointerCapture(e.pointerId);};c.el.onpointerup=e=>{const first=+c.el.dataset.drag,last=slot(e);delete c.el.dataset.drag;if(Math.abs(last-first)>=4){window.PVExperience?.interact();S.zoom=[Math.min(first,last),Math.max(first,last)];drawReplay();}if(c.el.hasPointerCapture(e.pointerId))c.el.releasePointerCapture(e.pointerId);};c.el.onpointercancel=()=>{delete c.el.dataset.drag;};}
 }
 const v=rows[S.hover];$('pointInfo').textContent=`${stamp(start+S.hover)} · 实测 ${fmt(v[0])} MW · 参考 ${v[7]?fmt(v[3]):'不足'} MW · 辐照 ${fmt(v[1])} W/m² · 气温 ${fmt(v[2])} °C · 参考组 ${v[4]??0} 条`;
 $('zoomReset').textContent=lo===0&&hi===95?'全天':'恢复全天';
 $('prevDay').disabled=S.day===`${S.year}-01-01`;$('nextDay').disabled=S.day===`${S.year}-12-31`;
}
function drawCharts(){if(!ready)return;scatter();heatmap();boxes();drawReplay();}
function assistant(query){
 const match=query.match(/(?:设为|改为|阈值)(?:为)?\s*(\d{2})\s*%/);
 if(match){const n=+match[1];if(n>=10&&n<=60&&n%5===0){S.threshold=n/100;S.selected=null;S.page=0;refresh(true);$('answer').textContent=`偏差阈值已调整至 ${n}%。${letter(S.site)} 站在${scopeLabel()}共有 ${candidates.length} 起候选事件，所有图表已同步更新。`;}else $('answer').textContent='可用偏差阈值为 10%—60%，步长 5%。';return;}
 if(/比较|对比|25|35/.test(query)){const a=currentEvents(.25),b=currentEvents(.35);$('answer').textContent=`${letter(S.site)} 站，${scopeLabel()}，连续至少 ${S.slots*15} 分钟。\n25% 阈值：${a.length} 起事件，候选时长 ${fmt(sum(a,'count')*.25)} 小时。\n35% 阈值：${b.length} 起事件，候选时长 ${fmt(sum(b,'count')*.25)} 小时。\n阈值变化可能拆分连续片段，应同时比较时长、覆盖率和具体事件。`;return;}
 if(/解释|原因|为什么|当前/.test(query)){$('answer').textContent=explanation();return;}
 if(/优先|排名|名额|事件/.test(query)){$('answer').textContent=candidates.length?`${letter(S.site)} 站，${scopeLabel()}共有 ${candidates.length} 起候选事件，按估计差额排序。本次名额 ${S.budget} 起。首位从 ${stamp(candidates[0].start)} 开始，差额 ${fmt(candidates[0].gap)} MWh。建议核对该时段的调度指令，再查设备告警与工单，确认原因后安排现场行动。`:explanation();return;}
 $('answer').textContent='本地助手支持“解释当前事件”“比较25%和35%”“把阈值设为35%”“优先复核哪些事件”。自由语言分析需要后续接入语言模型。';
}
function exportCSV(){const header=['电站','首采样时点','末采样时点','时段数','估计差额MWh','平均实测MW','平均参考MW','偏差阈值','持续时段条件','名额分配','触发前提','复核建议'];
 const rows=candidates.map((e,i)=>[S.site,stamp(e.start),stamp(e.end),e.count,e.gap.toFixed(3),(e.power/e.count).toFixed(3),(e.reference/e.count).toFixed(3),S.threshold,S.slots,i<S.budget?'优先复核':'候补','辐照≥200W/m²；参考样本≥30；参考出力≥装机5%；实测有效','核对调度记录，再查设备告警、测量与检修工单']);
 const csv=[header,...rows].map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`电站${S.site}_${S.month==='all'?'全年':S.month+'月'}_复核清单.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
for(let m=1;m<=12;m++){$('month').add(new Option(`${m} 月`,m));$('heatMonth').add(new Option(`${m} 月`,m));}
$('month').onchange=()=>chooseMonth($('month').value);
$('heatMonth').onchange=()=>{S.heatMonth=+$('heatMonth').value;if(S.month!=='all')chooseMonth(S.heatMonth);else heatmap();};
$('date').onchange=()=>{$('date').value?chooseDay($('date').value):$('date').value=S.day;};
$('prevDay').onclick=()=>chooseDay(stamp(dayIndex(S.day)-96).slice(0,10));$('nextDay').onclick=()=>chooseDay(stamp(dayIndex(S.day)+96).slice(0,10));
$('zoomReset').onclick=()=>{S.zoom=[0,95];drawReplay();};
$('threshold').oninput=()=>{S.threshold=+$('threshold').value/100;S.page=0;S.selected=null;refresh(true);};
$('duration').onchange=()=>{S.slots=+$('duration').value;S.page=0;S.selected=null;refresh(true);};
$('budget').onchange=()=>{S.budget=+$('budget').value;renderQueue();};
$('reset').onclick=()=>{const demo=S.year===2020&&PV_DATA[2],id=window.PVNavigation?.lockedSite()??(demo?2:PV_SUMMARY[0].id),first=Math.max(0,PV_DATA[id].rows.findIndex(r=>r[7]||r[0]!==null)),initialDay=demo?'2020-08-14':stamp(first).slice(0,10);Object.assign(S,{site:id,month:'all',day:initialDay,heatMonth:+initialDay.slice(5,7),threshold:.25,slots:4,budget:3,page:0,selected:null,hover:57,zoom:[0,95],bin:null,ringPage:0});refresh(true);};
$('export').onclick=exportCSV;
$('methodOpen').onclick=()=>{$('methods').showModal();hideTip();};$('assistantOpen').onclick=()=>{$('assistant').showModal();hideTip();};
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>$(b.dataset.close).close();
$('assistantForm').onsubmit=e=>{e.preventDefault();assistant($('question').value);};document.querySelectorAll('[data-query]').forEach(b=>b.onclick=()=>assistant(b.dataset.query));
function renderMeta(){
 $('year').innerHTML=[...CATALOG.keys()].sort().map(y=>`<option value="${y}">${y} 年</option>`).join('');$('year').value=S.year;
 $('stationSelect').innerHTML=PV_SUMMARY.map(s=>`<option value="${s.id}">${letter(s.id)} · ${escapeHTML(s.name||'电站 '+s.id)}</option>`).join('');$('stationSelect').value=S.site;
 $('month').options[0].textContent=`${S.year} 全年`;$('date').min=`${S.year}-01-01`;$('date').max=`${S.year}-12-31`;
 $('contextInfo').textContent=`${PV_SUMMARY.length} 站 · ${data().summary.referenceYear} 参考 / ${S.year} 回放`;
 const pages=Math.ceil(PV_SUMMARY.length/12);$('ringPageLabel').textContent=pages>1?`站群 ${S.ringPage+1} / ${pages}`:`${PV_SUMMARY.length} 座站点`;$('ringPrev').disabled=S.ringPage===0;$('ringNext').disabled=S.ringPage>=pages-1;
 $('qualityTable').innerHTML=PV_SUMMARY.map(s=>`<tr><td>${escapeHTML(s.name||'电站 '+s.id)}</td><td>${s.capacity}</td><td>${fmt(s.rows,0)}</td><td>${fmt(s.powerCoverage*100)}%</td><td>${s.daylight?fmt(s.coverage*100)+'%':'参考不足'}</td></tr>`).join('');$('qualityYear').textContent=`${S.year} 功率有效率`;
 const sources=[...new Set(PV_SUMMARY.map(s=>s.imported?'用户导入':'国家电网竞赛公开数据'))];$('activeSource').textContent=`当前分析 ${S.year} 年，共 ${PV_SUMMARY.length} 站。来源：${sources.join('、')}。导入数据按文件提供的当地时刻分析；站点沿圆周等距排布不表示地理位置或电网连接。`;
}
function switchYear(year,preferred){
 const all=CATALOG.get(+year);if(!all)return;S.year=+year;window.PV_DATA=Object.fromEntries(all);window.PV_SUMMARY=[...all.values()].map(x=>x.summary);S.site=preferred&&PV_DATA[preferred]?preferred:PV_DATA[S.site]?S.site:PV_SUMMARY[0].id;
 S.month='all';S.page=0;S.selected=null;S.bin=null;S.zoom=[0,95];S.ringPage=Math.floor(PV_SUMMARY.findIndex(s=>s.id===S.site)/12);
 const rows=data().rows,first=rows.findIndex(r=>r[7]||r[0]!==null);S.day=stamp(Math.max(0,first)).slice(0,10);S.heatMonth=+S.day.slice(5,7);S.hover=Math.max(0,first)%96;refresh(true);window.PVExperience?.catalogChanged();
}
function installImports(result){
 const active=CATALOG.get(result.analysisYear)||new Map(),all=[...CATALOG.values()].flatMap(m=>[...m.values()]);let next=Math.max(0,...all.map(d=>d.summary.id))+1;
 for(const d of result.datasets)if([...active.values()].some(x=>x.summary.imported&&x.summary.externalId===d.summary.externalId))throw new Error(`分析年中已有编号 ${d.summary.externalId}，请先清除已导入数据或更换编号。`);
 if(active.size+result.datasets.length>64)throw new Error('同一分析年最多展示 64 座站点，请分批研究。');
 for(const d of result.datasets){const previous=all.find(x=>x.summary.imported&&x.summary.externalId===d.summary.externalId);d.summary.id=previous?previous.summary.id:next++;active.set(d.summary.id,d);}CATALOG.set(result.analysisYear,active);switchYear(result.analysisYear,result.datasets[0].summary.id);
}
function clearImports(){for(const [year,items]of CATALOG){for(const [id,d]of items)if(d.summary.imported)items.delete(id);if(!items.size)CATALOG.delete(year);}switchYear(2020,2);}
function initCatalog(){for(const d of Object.values(PV_DATA)){d.summary.analysisYear=2020;d.summary.referenceYear=2019;d.summary.name=`电站 ${d.summary.id}`;}CATALOG.set(2020,new Map(Object.values(PV_DATA).map(d=>[d.summary.id,d])));}
$('year').onchange=()=>switchYear(+$('year').value);$('stationSelect').onchange=()=>chooseSite(+$('stationSelect').value);
$('ringPrev').onclick=()=>{S.ringPage--;renderRadial();renderMeta();};$('ringNext').onclick=()=>{S.ringPage++;renderRadial();renderMeta();};
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(drawCharts,100);});
window.addEventListener('scroll',hideTip,{passive:true});
Promise.all(PV_SUMMARY.map(s=>new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=`data/site${s.id}.js`;el.onload=resolve;el.onerror=()=>reject(new Error(`电站 ${s.id} 文件缺失`));document.body.appendChild(el);}))).then(()=>{initCatalog();ready=true;document.querySelector('.workspace').setAttribute('aria-busy','false');refresh(true);window.PVExperience?.onReady();}).catch(error=>{$('status').textContent=`加载失败：${error.message}。请保留完整的 data 文件夹后重新打开页面。`;$('enterWorkbench').setAttribute('aria-label','数据未能载入');document.querySelector('.launch-hint').textContent='请保留完整 data 文件夹，然后重新打开页面。';});

