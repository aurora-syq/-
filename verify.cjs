const fs=require('fs'),assert=require('assert'),vm=require('vm');
const E=require('./engine.js');
global.window={PV_DATA:{}};
vm.runInThisContext(fs.readFileSync(__dirname+'/data/summary.js','utf8'));
const good=[10,500,20,20,100,15,25,1,400],missing=[null,null,null,null,null,null,null,0,null];
assert.equal(E.events([good,good,missing,good,good],.25,4).length,0);
assert.equal(E.events([good,good,good,good],.25,4)[0].gap,10);
assert.equal(E.events([good,good,good,good],.6,4).length,0);
assert.deepEqual(E.range('2'),[2976,5760]);
const stats=[];
for(let i=1;i<=8;i++){
 vm.runInThisContext(fs.readFileSync(__dirname+`/data/site${i}.js`,'utf8'));
 const d=window.PV_DATA[i];assert.equal(d.rows.length,35136);
 assert.equal(d.rows.filter(r=>r[7]).length,d.summary.eligible);
 for(const r of d.rows)if(r[7]){assert(r[0]!==null&&r[3]>0&&r[4]>=30&&r[1]>=200);}
 const a=E.events(d.rows,.25,4),b=E.events(d.rows,.35,4);
 for(const e of a){assert(e.count>=4);assert.equal(e.end-e.start+1,e.count);assert(e.gap>0);}
 stats.push({site:i,rows:d.summary.rows,coverage:d.summary.coverage,events25:a.length,events35:b.length,correlation:d.summary.correlation});
}
assert.equal(stats[0].events25,122);assert.equal(stats[1].events25,157);
assert.equal(stats[0].events35,99);assert.equal(stats[1].events35,111);
assert.equal(stats.reduce((sum,s)=>sum+s.rows,0),543072);
const case2=E.events(window.PV_DATA[2].rows,.25,4).find(e=>E.stamp(e.start)==='2020-08-14 14:15');
assert(case2);assert(Math.abs(case2.gap-101.69)<.1);
console.log(JSON.stringify({checks:'passed',stations:stats,case:case2},null,2));
fs.writeFileSync(__dirname+'/data/verification.json',JSON.stringify({checks:'passed',stations:stats,case:case2},null,2));
