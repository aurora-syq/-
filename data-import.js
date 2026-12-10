/* Offline import adapter. No network access and no modification of source files. */
(function(root){
'use strict';
const FIELDS=['station_id','station_name','capacity_mw','timestamp','power_mw','irradiance_wm2','temperature_c'];
const STEP=900000;
function csvRows(text){const out=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else if(quoted||cell==='')quoted=!quoted;else throw new Error('CSV 引号位置不正确。');}else if(ch===','&&!quoted){row.push(cell);cell='';}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()!==''))out.push(row);row=[];cell='';}else cell+=ch;}if(quoted)throw new Error('CSV 存在未闭合的引号。');row.push(cell);if(row.some(x=>x.trim()!==''))out.push(row);return out;}
function timestamp(value,row){const s=String(value??'').trim(),m=s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);if(!m)throw new Error(`第 ${row} 行时间格式应为 YYYY-MM-DD HH:mm，使用源数据当地时刻。`);const [y,mo,d,h,mi,se]=m.slice(1).map(x=>+(x||0));const n=Date.UTC(y,mo-1,d,h,mi,se),t=new Date(n);if(y<1900||y>2100||t.getUTCFullYear()!==y||t.getUTCMonth()!==mo-1||t.getUTCDate()!==d||h>23||mi>59||mi%15!==0||se!==0)throw new Error(`第 ${row} 行时间无效，或不在 15 分钟采样网格上。`);return n;}
function num(v,label,row,required=false){if(v===null||v===undefined||String(v).trim()===''){if(required)throw new Error(`第 ${row} 行缺少${label}。`);return null;}if(typeof v!=='number'&&typeof v!=='string')throw new Error(`第 ${row} 行${label}必须为数值。`);const n=Number(v);if(!Number.isFinite(n))throw new Error(`第 ${row} 行${label}不是有限数值。`);return n===-99||n===.001?null:n;}
function parse(text,format='csv'){
 text=String(text).replace(/^\uFEFF/,'');let records,metadata={};if(format==='json'){let doc;try{doc=JSON.parse(text);}catch{throw new Error('JSON 格式错误，请使用标准 JSON 文件。');}records=Array.isArray(doc)?doc:doc.records;metadata=Array.isArray(doc)?{}:doc.metadata||{};}else{const table=csvRows(text.replace(/^\uFEFF/,''));if(!table.length)throw new Error('文件为空。');const headers=table.shift().map(x=>x.trim());for(const name of ['station_id','capacity_mw','timestamp','power_mw','irradiance_wm2'])if(!headers.includes(name))throw new Error(`缺少必需字段 ${name}。请下载模板核对列名。`);if(new Set(headers).size!==headers.length)throw new Error('CSV 表头存在重复列名。');records=table.map((row,i)=>{if(row.length!==headers.length)throw new Error(`第 ${i+2} 行列数与表头不同。`);return Object.fromEntries(headers.map((h,j)=>[h,row[j]]));});}
 if(!Array.isArray(records)||!records.length)throw new Error('没有可导入的记录，请先填写模板。');if(records.length>1000000)throw new Error('单次最多导入 100 万条记录，请按站点拆分文件。');
 const stations=new Map(),years=new Set(),clean=[];
 records.forEach((r,i)=>{if(!r||typeof r!=='object')throw new Error(`第 ${i+2} 行记录格式错误。`);for(const field of ['station_id','capacity_mw','timestamp','power_mw','irradiance_wm2'])if(!Object.prototype.hasOwnProperty.call(r,field))throw new Error(`第 ${i+2} 行缺少字段 ${field}。`);const id=String(r.station_id??'').trim(),name=String(r.station_name||id).trim(),cap=num(r.capacity_mw,'容量',i+2,true);if(!id||id.length>64||name.length>120)throw new Error(`第 ${i+2} 行站点编号为空或名称过长（编号≤64，名称≤120字符）。`);if(cap===null||cap<=0||cap>1000000)throw new Error(`第 ${i+2} 行容量必须大于 0 MW。`);const time=timestamp(r.timestamp,i+2),old=stations.get(id);if(old&&(old.capacity!==cap||old.name!==name))throw new Error(`站点 ${id} 的名称或容量不一致，请统一后再导入。`);if(!old)stations.set(id,{externalId:id,name,capacity:cap});years.add(new Date(time).getUTCFullYear());clean.push({id,time,power:num(r.power_mw,'功率',i+2),irr:num(r.irradiance_wm2,'辐照',i+2),temp:num(r.temperature_c,'气温',i+2)});});
 if(stations.size>32)throw new Error('单次最多导入 32 个站点，请拆分文件。');if(years.size>10)throw new Error('单次数据跨度最多 10 个年份，请按研究区间拆分。');return {records:clean,stations:[...stations.values()],years:[...years].sort((a,b)=>a-b),metadata};
}
const inRange=(v,lo,hi)=>v!==null&&v>=lo&&v<=hi?v:null;
const quant=(a,p)=>{const i=(a.length-1)*p,k=Math.floor(i);return a[k]+((a[k+1]??a[k])-a[k])*(i-k);};
async function build(parsed,referenceYear,analysisYear,source='用户导入'){
 referenceYear=+referenceYear;analysisYear=+analysisYear;if(!Number.isInteger(referenceYear)||!Number.isInteger(analysisYear)||referenceYear>=analysisYear||referenceYear<1900||analysisYear>2100)throw new Error('参考年份必须早于分析年份，以避免使用未来数据。');if(!parsed.years.includes(analysisYear))throw new Error('文件中没有所选分析年份的记录。');
 const start=Date.UTC(analysisYear,0,1),end=Date.UTC(analysisYear+1,0,1),count=(end-start)/STEP,result=[],groups=new Map(parsed.stations.map(s=>[s.externalId,[]]));for(const r of parsed.records)groups.get(r.id).push(r);
 for(const station of parsed.stations){const original=groups.get(station.externalId),times=new Map();let filteredValues=0;for(const r of original){times.set(r.time,(times.get(r.time)||0)+1);}const validRows=original.filter(r=>times.get(r.time)===1).map(r=>{const p=inRange(r.power,0,station.capacity*1.2),g=inRange(r.irr,0,1500),t=inRange(r.temp,-40,65);filteredValues+=(r.power!==null&&p===null)+(r.irr!==null&&g===null)+(r.temp!==null&&t===null);return {...r,power:p,irr:g,temp:t};});
 const train=validRows.filter(r=>new Date(r.time).getUTCFullYear()===referenceYear&&r.irr!==null&&r.irr>=200),useTemp=train.length>0&&train.filter(r=>r.temp!==null).length/train.length>=.8,bins=new Map();
 const key=r=>`${Math.floor(r.irr/100)}|${useTemp?Math.floor(r.temp/10):0}`;
 for(const r of train){if(r.power===null||(useTemp&&r.temp===null))continue;const k=key(r);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(r.power);}const reference=new Map();for(const [k,v]of bins){v.sort((a,b)=>a-b);reference.set(k,{ref:quant(v,.5),n:v.length,q25:quant(v,.25),q75:quant(v,.75)});}
 const referenceGroups = {};
 for (const r of train) {
   if (r.power === null || (useTemp && r.temp === null)) continue;
   const groupKey = key(r);
   (referenceGroups[groupKey] ??= []).push([new Date(r.time).toISOString().slice(0,16).replace('T',' '), r.power, r.irr, r.temp]);
 }
 const referenceKeys = Array(count).fill(null);
 for (const r of validRows) {
   if (r.time >= start && r.time < end && r.irr !== null && (!useTemp || r.temp !== null)) referenceKeys[(r.time-start)/STEP] = key(r);
 }
 const referenceDetail = {year: referenceYear, groups: referenceGroups, rowKeys: referenceKeys};
 const rows=Array.from({length:count},()=>[null,null,null,null,null,null,null,0,null]);let eligible=0,daylight=0,powerCount=0,observed=0;for(const r of validRows){if(r.time<start||r.time>=end)continue;observed++;const ref=r.irr!==null&&(!useTemp||r.temp!==null)?reference.get(key(r)):null;const ok=!!(r.irr!==null&&r.irr>=200&&r.power!==null&&ref&&ref.n>=30&&ref.ref>=station.capacity*.05&&(!useTemp||r.temp!==null));if(ok)eligible++;if(r.irr!==null&&r.irr>=200)daylight++;if(r.power!==null)powerCount++;rows[(r.time-start)/STEP]=[r.power,r.irr,r.temp,ref?.ref??null,ref?.n??null,ref?.q25??null,ref?.q75??null,ok?1:0,null].map((v,i)=>v===null?null:i===7?v:Math.round(v*1000)/1000);}
 const duplicateRows=original.filter(r=>times.get(r.time)>1).length,notes=[];if(duplicateRows)notes.push(`${duplicateRows} 条重复时间记录整组排除`);if(filteredValues)notes.push(`${filteredValues} 个越界值标为缺测`);if(!train.length)notes.push('参考年没有可用高辐照记录');if(!eligible)notes.push('没有满足参考条件的时点，仅可查看原始曲线');if(observed<count*.8)notes.push(`分析年记录覆盖 ${Math.round(observed/count*100)}%，缺口保留`);if(!useTemp)notes.push('气温参考不足，使用辐照单变量参考');
 let first=Infinity,last=-Infinity;for(const r of original){first=Math.min(first,r.time);last=Math.max(last,r.time);}
 const summary={...station,rows:original.length,duplicates:duplicateRows,temperatureModel:useTemp,eligible,daylight,coverage:daylight?eligible/daylight:0,powerCoverage:powerCount/count,recordCoverage:observed/count,first:new Date(first).toISOString().slice(0,16),last:new Date(last).toISOString().slice(0,16),analysisYear,referenceYear,source:String(source).slice(0,300),notes,imported:true};result.push({summary,columns:['power','irr','temp','ref','n','q25','q75','eligible','ghi'],start:`${analysisYear}-01-01`,intervalMinutes:15,rows,referenceDetail});await new Promise(resolve=>setTimeout(resolve,0));
 }
 return {datasets:result,analysisYear,referenceYear,totalRecords:parsed.records.length};
}
root.PVImporter={parse,build,FIELDS};if(typeof module!=='undefined')module.exports=root.PVImporter;
})(typeof window==='undefined'?globalThis:window);
