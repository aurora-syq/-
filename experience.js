'use strict';
(function(){
const HOLD_MS=6*60*1000,SCENE_MS=12000;
const flow={entered:false,mode:'launch',deadline:0,scene:-1,started:0,lastCursor:-1};
let parsed=null,staged=null,importGeneration=0,sourceName='用户导入';
const download=(name,text,type='text/plain;charset=utf-8')=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);};
const contract=`光伏脉络数据导入接口 v1\n\n支持 UTF-8 CSV、JSON 记录数组，或 {metadata:{source:"来源说明"},records:[...]}。\n必需列：station_id,capacity_mw,timestamp,power_mw,irradiance_wm2。\n可选列：station_name,temperature_c。\nstation_id：非空站点编号，最多64字符；同一分析年不可重复导入同一编号。\nstation_name：最多120字符，同编号的名称、容量必须一致。\ncapacity_mw：正数，单位MW。\ntimestamp：YYYY-MM-DD HH:mm[:ss] 或 YYYY-MM-DDTHH:mm[:ss]，按原始当地时刻，不进行时区转换。分钟只能为00、15、30、45，秒为00。\npower_mw：单位MW；irradiance_wm2：单位W/m²；temperature_c：单位°C。\n数值空白或null表示缺测，-99、0.001按当前样例口径视为缺测标记。非数值文字会报错。\n参考年份必须早于分析年份。无历史参考的站点可展示观测曲线，不能输出偏差判断。\n同站重复时刻整组排除，不插值。功率范围0—1.2倍容量、辐照0—1500、气温-40—65，其余值标为缺测。\n每次最多100MB、100万行、32站；同一分析年最多64站。站群圆球导航每组最多8站，支持分页；总览仅展示所选站点。\n所有处理在浏览器本地完成，导入数据仅保留本次会话，刷新后重新导入。\n\n程序接入\nawait window.PVWorkbench.importData({metadata:{source:"来源"},records:数组},{referenceYear:2023,analysisYear:2024,source:"来源"});\n返回 {analysisYear, stationIds, stationCount}。校验失败抛出错误，原有数据不受影响。请等待页面数据加载完成。\n该函数是浏览器数据适配接口，不是远程HTTP服务；后续后端可将获取的记录数组交给此接口。\n\n格式示例（仅说明字段，不是实测数据）\n{"station_id":"site-009","station_name":"格式示例站","capacity_mw":50,"timestamp":"2024-06-01 12:00","power_mw":30,"irradiance_wm2":600,"temperature_c":25}\n`;
function buildArtwork(){window.PVLaunchArt.build();}
function updateLaunch(){if(!ready)return;$('enterWorkbench').disabled=false;$('launchScreen').setAttribute('aria-busy','false');}

function renderFlow(){document.body.dataset.flow=flow.mode;}
function hold(){if(!flow.entered)return;flow.mode='manual';flow.deadline=Date.now()+HOLD_MS;renderFlow();}
function reservePageHeight(){
 // Keep background data changes from shortening the document and clamping scrollY.
 const surface=$('appSurface');surface.style.minHeight=Math.ceil(Math.max(surface.scrollHeight,surface.getBoundingClientRect().height))+'px';
}
function nextScene(){
 if(!ready||document.querySelector('dialog[open]'))return;
 reservePageHeight();
 const sites=window.PVNavigation?.playbackSites()||PV_SUMMARY;
 flow.scene=(flow.scene+1)%(sites.length*3);const station=sites[Math.floor(flow.scene/3)],phase=flow.scene%3;
 if(S.site!==station.id)chooseSite(station.id);
 if(phase===0)chooseMonth('all');
 else if(phase===1){const months=annual[S.site].months,m=months.reduce((best,v,i)=>v.hours>months[best].hours?i:best,0);chooseMonth(months[m].eligible?m+1:'all');}
 else if(candidates.length)chooseEvent(candidates[0].start);
 flow.started=Date.now();flow.lastCursor=-1;hideTip();renderFlow();
}
function startAuto(){if(!flow.entered||!ready)return;flow.mode='auto';flow.scene=(window.PVNavigation?.playbackSites()||PV_SUMMARY).findIndex(s=>s.id===S.site)*3-1;nextScene();renderFlow();}
function tick(){if(!flow.entered||!ready||document.hidden||!window.PVNavigation?.canPlayback())return;const now=Date.now();if(document.querySelector('dialog[open]')){flow.mode='manual';flow.deadline=now+HOLD_MS;renderFlow(now);return;}if(flow.mode==='manual'&&now>=flow.deadline)startAuto();if(flow.mode==='auto'){
 if(now-flow.started>=SCENE_MS)nextScene();const first=dayIndex(S.day),lo=S.selected?Math.max(0,S.selected.start-first):20,hi=S.selected?Math.min(95,S.selected.end-first):80,slot=Math.round(lo+(hi-lo)*Math.min(1,(now-flow.started)/SCENE_MS));if(slot!==flow.lastCursor&&!matchMedia('(prefers-reduced-motion: reduce)').matches){S.hover=slot;flow.lastCursor=slot;drawReplay();}}
 renderFlow(now);
}
async function enter(){if(!ready||flow.entered||flow.entering)return;flow.entering=true;document.body.classList.add('entering');$('launchScreen').classList.add('leaving');await new Promise(r=>setTimeout(r,matchMedia('(prefers-reduced-motion: reduce)').matches?30:1000));$('launchScreen').hidden=true;flow.entering=false;flow.entered=true;$('appSurface').inert=false;$('appSurface').removeAttribute('aria-hidden');document.body.classList.remove('on-launch','entering');$('launchScreen').classList.remove('leaving');hold();window.PVNavigation?.enter();}
function home(){flow.entered=false;flow.mode='launch';$('launchScreen').hidden=false;document.body.classList.add('on-launch');$('appSurface').inert=true;$('appSurface').setAttribute('aria-hidden','true');updateLaunch();window.PVNavigation?.onHome();$('enterWorkbench').focus({preventScroll:true});renderFlow();}
$('enterWorkbench').onclick=enter;$('homeOpen').onclick=home;
function activity(e){
 if(!flow.entered||e.target.closest?.('#launchScreen'))return;
 const target=e.target.closest?.('button,select,input,textarea,a,[role="button"],[contenteditable="true"],canvas,#radial [data-site]');
 if(!target)return;
 if(e.type==='pointerdown'&&(e.pointerType==='touch'||e.button!==0))return;
 if(e.type==='keydown'){
  const editable=target.matches('input,select,textarea,[contenteditable="true"]');
  const activation=(e.key==='Enter'||e.key===' ')&&target.matches('button,a,[role="button"]');
  if(!editable&&!activation)return;
  if(['Tab','Shift','Control','Alt','Meta','Escape'].includes(e.key))return;
 }
 hold();
}
// Mere pointer movement, wheel/touch scrolling and page-navigation keys do not interrupt playback.
for(const type of ['pointerdown','click','keydown','input','change'])document.addEventListener(type,activity,{capture:true,passive:true});
window.addEventListener('resize',()=>{$('appSurface').style.minHeight='';});
setInterval(tick,250);
function invalidate(){staged=null;importGeneration++;$('applyImport').disabled=true;$('importPreview').innerHTML='';}
function message(text,error=false){$('importMessage').textContent=text;$('importMessage').classList.toggle('error',error);}
$('importOpen').onclick=()=>{$('importDialog').showModal();hold();hideTip();};
$('downloadTemplate').onclick=()=>download('光伏数据导入模板.csv','\ufeff'+PVImporter.FIELDS.join(',')+'\r\n','text/csv;charset=utf-8');$('downloadContract').onclick=()=>download('光伏数据接口说明.txt',contract);
$('importFile').onchange=async()=>{invalidate();parsed=null;$('previewImport').disabled=true;const file=$('importFile').files[0];if(!file)return;const token=importGeneration;if(file.size>100*1024*1024){message('文件超过 100 MB，请按站点或年份拆分。',true);return;}message('正在读取并检查字段…');try{const text=await file.text();if(token!==importGeneration)return;parsed=PVImporter.parse(text,file.name.toLowerCase().endsWith('.json')?'json':'csv');sourceName=file.name;const years=parsed.years,refs=[...new Set([years[0]-1,...years])].sort((a,b)=>a-b);$('importReference').innerHTML=refs.map(y=>`<option>${y}</option>`).join('');$('importAnalysis').innerHTML=years.map(y=>`<option>${y}</option>`).join('');$('importAnalysis').value=years.at(-1);$('importReference').value=years.length>1?years[0]:years[0]-1;$('importReference').disabled=false;$('importAnalysis').disabled=false;$('previewImport').disabled=false;message(`已读取 ${fmt(parsed.records.length,0)} 条记录、${parsed.stations.length} 站，年份 ${years.join(' / ')}。请选择参考年和分析年，再校验预览。`);}catch(error){message(error.message,true);}};
$('importReference').onchange=invalidate;$('importAnalysis').onchange=invalidate;
$('previewImport').onclick=async()=>{if(!parsed)return;invalidate();const token=importGeneration;$('previewImport').disabled=true;message('正在建立参考与检查缺口…');try{const result=await PVImporter.build(parsed,+$('importReference').value,+$('importAnalysis').value,sourceName);if(token!==importGeneration)return;staged=result;$('importPreview').innerHTML=`<table><thead><tr><th>站点 / 容量</th><th>可分析时长</th><th>检查结果</th></tr></thead><tbody>${result.datasets.map(d=>`<tr><td><b>${escapeHTML(d.summary.name)}</b><br>${d.summary.capacity} MW · ${escapeHTML(d.summary.externalId)}</td><td>${fmt(d.summary.eligible*.25)} 小时</td><td>${escapeHTML(d.summary.notes.join('；')||'满足当前参考条件')}</td></tr>`).join('')}</tbody></table>`;$('applyImport').disabled=false;message(`预览完成，准备加入 ${result.datasets.length} 站的 ${result.analysisYear} 年数据。来源：${sourceName}。`);}catch(error){message(error.message,true);}finally{$('previewImport').disabled=!parsed;}};
$('applyImport').onclick=()=>{if(!staged)return;try{installImports(staged);$('importDialog').close();message('导入完成；本次会话有效。');invalidate();hold();}catch(error){message(error.message,true);}};
$('clearImports').onclick=()=>{clearImports();invalidate();message('本次导入的数据已清除，恢复内置示例。');};
window.PVExperience={onReady:updateLaunch,interact:hold,catalogChanged:()=>{$('appSurface').style.minHeight='';flow.scene=PV_SUMMARY.findIndex(s=>s.id===S.site)*3-1;updateLaunch();}};
window.PVWorkbench={async importData(document,options={}){if(!ready)throw new Error('请等待内置数据加载完成。');const input=PVImporter.parse(JSON.stringify(document),'json'),analysisYear=+(options.analysisYear??input.years.at(-1)),referenceYear=+(options.referenceYear??(input.years.length>1?input.years[0]:analysisYear-1)),result=await PVImporter.build(input,referenceYear,analysisYear,options.source||input.metadata.source||'程序导入');installImports(result);hold();return {analysisYear,stationIds:result.datasets.map(d=>d.summary.id),stationCount:result.datasets.length};},getImportSchema:()=>({version:1,fields:[...PVImporter.FIELDS],intervalMinutes:15,format:['csv','json'],maxFileMB:100,sessionOnly:true})};
buildArtwork();if(ready)updateLaunch();
})();
