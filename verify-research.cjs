const fs=require('fs'),vm=require('vm'),assert=require('assert');
const R=require('./research-engine.js');
const I=require('./data-import.js');
const root=__dirname+'/';
const sandbox={window:{PV_DATA:{},PV_REFERENCE:{}}};vm.createContext(sandbox);
let checked=0;const audits=[];
for(let site=1;site<=8;site++){
 vm.runInContext(fs.readFileSync(root+`data/site${site}.js`,'utf8'),sandbox);
 vm.runInContext(fs.readFileSync(root+`data/reference${site}.js`,'utf8'),sandbox);
 const data=sandbox.window.PV_DATA[site],ref=sandbox.window.PV_REFERENCE[site];
 const summaries=Object.fromEntries(Object.entries(ref.groups).map(([key,samples])=>[key,R.describe(samples)]));
 data.rows.forEach((row,index)=>{
  if(row[4]===null)return;
  const group=summaries[ref.rowKeys[index]];assert(group);
  assert.equal(group.count,row[4]);
  for(const [property,column]of [['median',3],['q25',5],['q75',6]]) assert(Math.abs(group[property]-row[column])<=.000501);
  checked++;
 });
 const audit=R.validation(ref,data.summary.capacity);
 assert(audit.tested<=audit.total);audits.push({site,tested:audit.tested,total:audit.total,mae:audit.mae,coverage:audit.coverage});
}
const synthetic={groups:{'6|2':Array.from({length:80},(_,i)=>[i<40?'2019-01-01 12:00':'2019-02-01 12:00',i<40?40:60,600,25])}};
assert.equal(R.validation(synthetic,100).mae,20);
assert.equal(R.validation(synthetic,100).tested,80);
assert.equal(R.validation({groups:{a:synthetic.groups['6|2'].slice(0,40)}},100).tested,0);
(async()=>{
 const records=[];for(const year of [2023,2024])for(let i=0;i<40;i++)records.push({station_id:'test',capacity_mw:100,timestamp:new Date(Date.UTC(year,5,1,8)+i*900000).toISOString().slice(0,16),power_mw:year===2023?40:20,irradiance_wm2:600,temperature_c:25});
 const dataset=(await I.build(I.parse(JSON.stringify(records),'json'),2023,2024)).datasets[0];
 assert.equal(dataset.referenceDetail.groups['6|2'].length,40);
 assert.equal(dataset.referenceDetail.rowKeys[dataset.rows.findIndex(row=>row[7])],'6|2');
 const report={passed:true,referenceRowsChecked:checked,checks:['8站参考样本数、中位数及四分位数与工作台逐行一致','整月留出算例误差20MW，排除同月泄漏','单月样本无法留出检验时显示无结果','导入数据保留原始同组样本及精确分组键'],audits};
 fs.writeFileSync(root+'data/research-verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exit(1)});
