'use strict';
(function () {
  const byId = id => document.getElementById(id);
  const screen = byId('navigationScreen');
  const stage = byId('navigationStage');
  const moduleDialog = byId('navigationDialog');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const center = {x: 500, y: 410};
  const limits = {maxPerPage:[3,12],ballRadius:[28,48],ringGapDegrees:[.2,8],morphCycleMs:[8000,60000],orbitCycleMs:[30000,240000],enterDurationMs:[600,3000],returnDurationMs:[1000,4000]};
  let settings = {...window.PV_NAVIGATION_CONFIG};
  let keyboardMode = false;
  document.documentElement.dataset.navigationInput='pointer';
  const modules = [
    {id:'weather', label:'气象出力与历史参考', lines:['气象出力','历史参考'], topic:'weather', color:'#279a83'},
    {id:'heat', label:'日内偏差热力', lines:['日内偏差','热力分析'], panel:'.heat-panel', color:'#4d9eb7'},
    {id:'distribution', label:'同辐照出力分布', lines:['同辐照','出力分布'], panel:'.distribution-panel', color:'#8ba25b'},
    {id:'replay', label:'出力与气象回放', lines:['功率气象','事件回放'], topic:'replay', color:'#448ac3'},
    {id:'queue', label:'候选复核队列', lines:['候选事件','复核队列'], topic:'queue', color:'#b68d52'},
    {id:'rules', label:'复核规则', lines:['复核规则','条件调整'], panel:'.rules-panel', color:'#aa798d'},
    {id:'timeline', label:'年度变化', lines:['年度变化','月份分析'], panel:'.timeline-panel', color:'#699e86'},
    {id:'metrics', label:'运行指标与数据覆盖', lines:['运行指标','数据覆盖'], panel:'.station-panel', color:'#6d8cba'}
  ];
  const controls = [
    {id:'year', title:'分析年份', color:'#6c9aa9'},
    {id:'month', title:'分析范围', color:'#79a58a'},
    {id:'import', title:'导入数据', color:'#96a568'},
    {id:'reset', title:'重置视图', color:'#bf9d66'},
    {id:'methods', title:'数据与方法', color:'#8c94b6'}
  ];
  let view = 'launch';
  let busy = false;
  let page = 0;
  let locked = null;
  let transition = null;
  let frameTime = 0;
  let orbitElapsed = 0;
  let orbitAngle = 0;
  let orbitMorph = 0;
  let restorePanel = null;
  let dialogOpener = null;

  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = value => value * value * (3 - 2 * value);
  const position = (radius, angle, cx=center.x, cy=center.y) => ({x:cx+radius*Math.cos(angle), y:cy+radius*Math.sin(angle)});
  const pointText = (x,y,value,size=18,color='#355b68',extra='') => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" fill="${color}" ${extra}>${escapeHTML(value)}</text>`;
  const visibleSites = () => PV_SUMMARY.slice(page*settings.maxPerPage,(page+1)*settings.maxPerPage);
  const pageCount = () => Math.max(1,Math.ceil(PV_SUMMARY.length/settings.maxPerPage));
  const catalogKey = () => S.year+':'+PV_SUMMARY.map(site=>site.id).join(',');
  function layoutFor(count) {
    return {count,canMorph:count>=3,ballRadius:Math.min(48,Math.max(28,settings.ballRadius*Math.sqrt(8/Math.max(1,count)))),halfArcAngle:Math.PI/Math.max(1,count)-settings.ringGapDegrees*Math.PI/360};
  }
  function focusDestination(element) {
    if(keyboardMode)element?.focus({preventScroll:true});
  }
  const frame = content => `<svg class="navigation-graphic" viewBox="${innerWidth<600?'110 0 780 820':'0 0 1000 820'}" aria-label="${view==='station'?'所选站点的分析主题':'站群导航'}">${definitions()}${content}</svg>`;

  function definitions() {
    return `<defs><radialGradient id="navigationCore" cx="38%" cy="24%" r="82%"><stop stop-color="#ffffff"/><stop offset=".6" stop-color="#f0f8f2"/><stop offset="1" stop-color="#dcece6"/></radialGradient><filter id="navigationShadow" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#648f7c" flood-opacity=".12"/></filter>${PV_SUMMARY.map(site=>`<radialGradient id="stationTint${site.id}" cx="30%" cy="20%" r="85%"><stop stop-color="#ffffff"/><stop offset=".48" stop-color="${siteColor(site.id)}" stop-opacity=".12"/><stop offset="1" stop-color="${siteColor(site.id)}" stop-opacity=".5"/></radialGradient>`).join('')}</defs>`;
  }

  function sectorPath(cx,cy,inner,outer,start,end) {
    const p=position(inner,start,cx,cy),q=position(outer,start,cx,cy);
    const r=position(outer,end,cx,cy),s=position(inner,end,cx,cy);
    const large=end-start>Math.PI?1:0;
    return `M ${p.x} ${p.y} L ${q.x} ${q.y} A ${outer} ${outer} 0 ${large} 1 ${r.x} ${r.y} L ${s.x} ${s.y} A ${inner} ${inner} 0 ${large} 0 ${p.x} ${p.y} Z`;
  }

  function activate(element, action) {
    element.addEventListener('click',event=>{if(!busy){PVExperience.interact();action(event);}});
    element.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '){event.preventDefault();if(!busy){PVExperience.interact();action(event);}}
    });
  }

  function copyAmbient(target,prefix) {
    for(const id of ['chartRiver','energyHorizon','cornerLeaves']) {
      const clone=byId(id).cloneNode(true);
      clone.removeAttribute('id');
      const idMap=new Map();
      clone.querySelectorAll('[id]').forEach(node=>{const old=node.id;node.id=prefix+old;idMap.set(old,node.id);});
      clone.querySelectorAll('*').forEach(node=>{
        for(const attribute of [...node.attributes]) {
          let value=attribute.value;
          for(const [old,next] of idMap) value=value.replaceAll(`url(#${old})`,`url(#${next})`);
          if(value!==attribute.value) node.setAttribute(attribute.name,value);
        }
      });
      target.appendChild(clone);
    }
  }

  function setView(next) {
    view=next;
    document.body.dataset.view=next;
    screen.hidden=next==='overview'||next==='launch';
    screen.inert=screen.hidden;
    const app=byId('appSurface');
    app.inert=next!=='overview';
    if(app.inert) app.setAttribute('aria-hidden','true'); else app.removeAttribute('aria-hidden');
    byId('navigationBack').hidden=next==='orbit'||next==='launch';
    byId('navigationBack').textContent='返回站群';
    byId('navigationStatus').textContent='';
    updateContext();
  }

  function updateContext() {
    if(!ready) return;
    byId('navigationContext').textContent=view==='station'||view==='overview'
      ? `${letter(S.site)} · ${siteName(S.site)} · ${scopeLabel()}`
      : `${PV_SUMMARY.length} 座光伏站 · ${scopeLabel()}`;
  }

  function drawOrbit() {
    page=Math.min(page,pageCount()-1);
    if(reducedMotion.matches){orbitAngle=0;orbitMorph=0;}
    const sites=visibleSites();
    const satellites=sites.map(site=>`<g class="orbit-satellite" data-orbit-site="${site.id}" role="button" tabindex="0" aria-label="进入${escapeHTML(siteName(site.id))}，${site.capacity} MW"><title>${escapeHTML(siteName(site.id))} · ${S.year} 年 · ${site.eligible?'候选 '+annual[site.id].events.length+' 起；参考覆盖 '+fmt(site.coverage*100)+'%':'参考不足，不能据零事件判定正常'}。内弧为全年参考覆盖率，内侧十二小柱为月候选时长占比。</title><path fill="url(#stationTint${site.id})" stroke="${siteColor(site.id)}" stroke-width="1.6"/><g class="orbit-label">${pointText(0,-2,letter(site.id),25,siteColor(site.id),'font-weight="600"')}${pointText(0,19,fmt(site.capacity)+' MW',12,siteColor(site.id))}</g></g>`).join('');
    stage.innerHTML=frame(`<circle cx="500" cy="410" r="280" fill="none" stroke="#a6c8bd" stroke-opacity=".4" stroke-dasharray="2 9"/><g id="orbitDataRings">${orbitData(sites)}</g><g id="orbitCore" role="button" tabindex="0" aria-label="打开站群分析设置"><circle id="orbitCoreCircle" cx="500" cy="410" r="124" fill="url(#navigationCore)" stroke="#aacdbc" stroke-width="1.5" filter="url(#navigationShadow)"/><g id="orbitCoreText">${pointText(500,381,'光伏脉络',30,'#285b5b','font-weight="600"')}${pointText(500,418,PV_SUMMARY.length+' 座站点',18)}${pointText(500,449,fmt(PV_SUMMARY.reduce((n,s)=>n+s.capacity,0))+' MW',16,'#6b8d83')}${pointText(500,480,'分析设置 ↗',13,'#78978a')}</g></g>${satellites}`);
    stage.querySelectorAll('[data-orbit-site]').forEach(node=>activate(node,()=>beginTransition('station',Number(node.dataset.orbitSite))));
    activate(byId('orbitCore'),()=>beginTransition('controls'));
    byId('navigationPager').hidden=pageCount()===1;
    byId('navigationPage').textContent=`${page+1} / ${pageCount()}`;
    byId('navigationPrevious').disabled=page===0;
    byId('navigationNext').disabled=page+1>=pageCount();
    paintOrbit(orbitAngle,orbitMorph);
  }

  function orbitData(sites) {
    let drawing='';
    sites.forEach((site,index)=>{
      const angle=-Math.PI/2+index*Math.PI*2/sites.length;
      const width=Math.min(.72,Math.PI*2/sites.length*.83);
      const coverage=site.daylight?site.coverage:0;
      drawing+=`<path d="${sectorPath(500,410,162,168,angle-width/2,angle+width/2)}" fill="#dfe9e4"/>`;
      if(coverage>0) drawing+=`<path d="${sectorPath(500,410,162,168,angle-width/2,angle-width/2+width*coverage)}" fill="${siteColor(site.id)}" opacity=".72"/>`;
      annual[site.id].months.forEach((month,m)=>{
        const ratio=month.eligible?month.hours/(month.eligible*.25):0;
        const start=angle-width/2+m*width/12;
        drawing+=`<path d="${sectorPath(500,410,182,184+ratio*27,start,start+width/12*.82)}" fill="${month.eligible?siteColor(site.id):'#b9c8c2'}" opacity=".68"/>`;
      });
    });
    return drawing;
  }

  function satellitePath(angle,morph,radiusScale=1,sizeScale=1,count=8) {
    const vertices=[];
    const layout=layoutFor(count);
    const radius=(280-28*morph)*radiusScale;
    const halfWidth=layout.halfArcAngle;
    const thickness=Math.min(23,layout.ballRadius*.65);
    for(let i=0;i<64;i++) {
      const phase=i*Math.PI*2/64;
      const sine=Math.sin(phase),cosine=Math.cos(phase);
      const ballRadial=layout.ballRadius*cosine*sizeScale;
      const ballTangent=layout.ballRadius*sine*sizeScale;
      const ball=position(radius+ballRadial,angle);
      ball.x-=ballTangent*Math.sin(angle);ball.y+=ballTangent*Math.cos(angle);
      const arcAngle=angle+Math.sign(sine)*Math.pow(Math.abs(sine),.37)*halfWidth*sizeScale;
      const ribbon=position(radius+thickness*Math.sign(cosine)*Math.pow(Math.abs(cosine),.37)*sizeScale,arcAngle);
      const x=ball.x*(1-morph)+ribbon.x*morph,y=ball.y*(1-morph)+ribbon.y*morph;
      vertices.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
    }
    return 'M '+vertices.join(' L ')+' Z';
  }

  function paintOrbit(angle,morph,progress=0) {
    const sites=visibleSites();
    stage.querySelectorAll('[data-orbit-site]').forEach((node,index)=>{
      const theta=angle-Math.PI/2+index*Math.PI*2/sites.length;
      const selected=transition?.site===Number(node.dataset.orbitSite);
      const inward=transition?.kind==='controls'||transition?.kind==='return'||selected;
      const radiusScale=transition?(inward?1-progress:1+progress*4.4):1;
      const sizeScale=transition?(inward?1-progress*.93:1-progress*.25):1;
      node.querySelector('path').setAttribute('d',satellitePath(theta,morph,radiusScale,sizeScale,sites.length));
      const location=position((280-28*morph)*radiusScale,theta);
      node.querySelector('.orbit-label').setAttribute('transform',`translate(${location.x} ${location.y})`);
      node.querySelector('.orbit-label').style.opacity='1';
      node.style.opacity=transition?String(inward?1-progress:1-Math.max(0,progress-.65)/.35):'1';
    });
    const core=byId('orbitCoreCircle');
    if(core) core.setAttribute('r',124+progress*(transition?.kind==='controls'||transition?.origin==='controls'?121:31));
    if(byId('orbitDataRings')) {
      byId('orbitDataRings').style.opacity=String(1-progress);
      byId('orbitDataRings').setAttribute('transform',`rotate(${angle*180/Math.PI} 500 410)`);
    }
    if(byId('orbitCoreText')) byId('orbitCoreText').style.opacity=String(1-progress);
  }

  function beginTransition(kind,site=null) {
    if(busy||view!=='orbit') return;
    busy=true;screen.setAttribute('aria-busy','true');
    transition={kind,site,start:performance.now(),angle:orbitAngle,morph:orbitMorph,catalog:catalogKey(),duration:settings.enterDurationMs};
    if(reducedMotion.matches) finishTransition();
  }

  function finishTransition() {
    const result=transition;
    transition=null;busy=false;screen.removeAttribute('aria-busy');
    if(result.kind==='return') {
      byId('returnGhost')?.remove();
      orbitMorph=0;orbitElapsed=0;orbitAngle=0;frameTime=0;
      paintOrbit(0,0);updateContext();
      byId('navigationPager').hidden=pageCount()===1;
      focusDestination(byId('orbitCore'));PVExperience.interact();return;
    }
    byId('navigationPager').hidden=true;
    if(result.kind==='station') {
      locked=result.site;
      chooseSite(result.site);
      setView('station');drawStation();
      focusDestination(byId('stationOverview'));
    } else {
      locked=null;setView('controls');drawControls();
      focusDestination(stage.querySelector('[data-control]'));
    }
  }

  function drawControls() {
    const drawing=controls.map((control,index)=>{
      const start=-Math.PI/2+index*Math.PI*2/5,end=start+Math.PI*2/5;
      const label=position(162,(start+end)/2);
      const value=control.id==='year'?`${S.year} 年`:control.id==='month'?(S.month==='all'?'全年':S.month+' 月'):control.id==='import'?'CSV / JSON':control.id==='reset'?'恢复默认条件':'来源与口径';
      return `<g role="button" tabindex="0" data-control="${control.id}" aria-label="${control.title}"><path d="${sectorPath(500,410,78,245,start+.008,end-.008)}" fill="${control.color}" fill-opacity=".17" stroke="${control.color}" stroke-opacity=".38"/>${pointText(label.x,label.y-4,control.title,21,control.color,'font-weight="600"')}${pointText(label.x,label.y+25,value,14,'#678078')}</g>`;
    }).join('');
    stage.innerHTML=frame(`<circle cx="500" cy="410" r="245" fill="#f8fcf7" fill-opacity=".8" filter="url(#navigationShadow)"/>${drawing}<g id="controlsReturn" role="button" tabindex="0" aria-label="返回站群"><circle cx="500" cy="410" r="74" fill="url(#navigationCore)" stroke="#c3d7ca"/>${pointText(500,406,'返回',23)}${pointText(500,437,'站群',17,'#6c8f82')}</g>`);
    stage.querySelectorAll('[data-control]').forEach(node=>activate(node,()=>openControl(node.dataset.control,node)));
    activate(byId('controlsReturn'),showOrbit);
    byId('navigationPager').hidden=true;
  }

  function stationCore() {
    const summary=data().summary;
    const count=scopeStats.eligible?fmt(candidates.length,0)+' 起':'参考不足';
    return `<circle cx="500" cy="410" r="155" fill="url(#navigationCore)" stroke="${color()}" stroke-opacity=".4" filter="url(#navigationShadow)"/>${pointText(500,316,'当前分析站点',16,'#75928a')}${pointText(500,371,letter(S.site),53,color(),'font-weight="600"')}${pointText(500,401,shortName(S.site),17)}${pointText(500,432,scopeLabel()+' · '+fmt(summary.capacity)+' MW',14,'#75928a')}${pointText(500,471,count,30,'#315a66')}${pointText(500,497,'候选复核事件',13,'#7c958e')}<g id="stationOverview" role="button" tabindex="0" aria-label="打开${escapeHTML(siteName(S.site))}单站总览"><rect x="445" y="516" width="110" height="32" rx="16" fill="${color()}" fill-opacity=".13" stroke="${color()}" stroke-opacity=".35"/>${pointText(500,538,'总览 ↗',16,color())}</g>`;
  }

  function drawStation() {
    let drawing='';
    modules.forEach((module,index)=>{
      const angle=-Math.PI/2+index*Math.PI/4;
      const outer=position(310,angle),inner=position(174,angle-.38);
      const first=position(225,angle-.42),second=position(275,angle-.24);
      drawing+=`<path class="theme-connector" d="M ${inner.x} ${inner.y} C ${first.x} ${first.y} ${second.x} ${second.y} ${outer.x} ${outer.y}" fill="none" stroke="${module.color}" stroke-opacity=".48" stroke-width="1.5"/><circle cx="${inner.x}" cy="${inner.y}" r="3" fill="${module.color}" opacity=".55"/><g class="theme-node" data-module="${module.id}" role="button" tabindex="0" aria-label="打开${module.label}"><circle cx="${outer.x}" cy="${outer.y}" r="64" fill="#f9fcf8" fill-opacity=".93" stroke="${module.color}" stroke-opacity=".57" filter="url(#navigationShadow)"/><circle cx="${outer.x}" cy="${outer.y}" r="58" fill="${module.color}" fill-opacity=".07"/>${pointText(outer.x,outer.y-4,module.lines[0],20,module.color,'font-weight="600"')}${pointText(outer.x,outer.y+22,module.lines[1],16,'#718c81')}</g>`;
    });
    const coverage=data().summary.daylight?data().summary.coverage:0;
    drawing+=`<circle cx="500" cy="410" r="167" fill="none" stroke="#dee9e2" stroke-width="5"/>`;
    if(coverage) drawing+=`<path d="${sectorPath(500,410,164.5,169.5,-Math.PI/2,-Math.PI/2+Math.min(.9999,coverage)*Math.PI*2)}" fill="${color()}" opacity=".7"/>`;
    stage.innerHTML=frame(drawing+`<g class="station-hub">${stationCore()}</g>`);
    stage.querySelectorAll('[data-module]').forEach(node=>activate(node,()=>openModule(node.dataset.module,node)));
    activate(byId('stationOverview'),showOverview);
    byId('navigationPager').hidden=true;
  }

  async function showOverview() {
    if(busy) return;
    busy=true;
    screen.classList.add('navigation-fading');
    await delay(450);
    setView('overview');
    renderRadial();renderMeta();updateOverviewLabels();drawCharts();
    byId('appSurface').classList.add('overview-arrival');
    screen.classList.remove('navigation-fading');
    await delay(450);
    byId('appSurface').classList.remove('overview-arrival');
    busy=false;PVExperience.interact();
    byId('overviewBack').focus({preventScroll:true});
  }

  async function backToStation() {
    if(busy) return;
    busy=true;
    byId('appSurface').classList.add('overview-leaving');
    await delay(400);
    setView('station');drawStation();
    byId('appSurface').classList.remove('overview-leaving');
    screen.classList.add('navigation-arrival');
    await delay(400);screen.classList.remove('navigation-arrival');
    busy=false;PVExperience.interact();
    focusDestination(byId('stationOverview'));
  }

  function showOrbit() {
    if(busy||view==='orbit') return;
    const origin=view,previous=stage.querySelector('svg');
    const ghost=document.createElementNS('http://www.w3.org/2000/svg','g');
    ghost.id='returnGhost';ghost.setAttribute('aria-hidden','true');ghost.style.pointerEvents='none';
    for(const child of previous.children)if(child.tagName.toLowerCase()!=='defs')ghost.appendChild(child.cloneNode(true));
    ghost.querySelectorAll('*').forEach(node=>{for(const name of ['id','tabindex','role','aria-label'])node.removeAttribute(name);});
    locked=null;
    busy=true;screen.setAttribute('aria-busy','true');
    orbitAngle=0;orbitMorph=0;
    transition={kind:'return',origin,start:performance.now(),angle:0,morph:0,catalog:catalogKey(),duration:settings.returnDurationMs};
    setView('orbit');drawOrbit();
    stage.querySelector('svg').appendChild(ghost);
    byId('navigationPager').hidden=true;
    paintOrbit(0,0,1);PVExperience.interact();
    if(reducedMotion.matches)finishTransition();
  }

  function delay(milliseconds) { return new Promise(resolve=>setTimeout(resolve,reducedMotion.matches?15:milliseconds)); }

  function openControl(id,source) {
    if(id==='methods'){byId('methodOpen').click();return;}
    if(id==='import'){byId('importOpen').click();return;}
    if(id==='reset') {
      byId('reset').click();
      byId('navigationStatus').textContent='分析条件已恢复默认';
      return;
    }
    const label=byId(id).closest('label');
    showPanelDialog(id==='year'?'分析年份':'分析范围',source);
    const host=document.createElement('div');host.className='control-field';
    byId('navigationDialogBody').appendChild(host);
    moveInto(label,host);
    const explanation=document.createElement('p');
    explanation.className='module-explanation';
    explanation.textContent=id==='year'?'选择已载入的分析年份。新增年份可从“导入数据”接入。':'选择全年或某个月份，后续站点、专题与总览按该范围分析。';
    host.appendChild(explanation);
    byId(id).focus();
  }

  function showPanelDialog(title,source) {
    dialogOpener=source;
    byId('navigationDialogTitle').textContent=title;
    byId('navigationDialogContext').textContent=`${letter(S.site)} · ${siteName(S.site)} · ${scopeLabel()}`;
    byId('navigationDialogBody').replaceChildren();
    moduleDialog.appendChild(byId('tooltip'));
    moduleDialog.showModal();
    PVExperience.interact();hideTip();
  }

  function moveInto(panel,host) {
    const placeholder=document.createComment('Panel location');
    panel.before(placeholder);
    const canvasHeights=[...panel.querySelectorAll('canvas')].map(canvas=>[canvas,canvas.dataset.logicalHeight]);
    panel.classList.add('module-panel');
    host.appendChild(panel);
    for(const [canvas] of canvasHeights) canvas.dataset.logicalHeight=canvas.id==='heatmap'?'430':'310';
    restorePanel=()=>{
      for(const [canvas,height] of canvasHeights) {if(height)canvas.dataset.logicalHeight=height;else delete canvas.dataset.logicalHeight;}
      panel.classList.remove('module-panel');placeholder.replaceWith(panel);
      restorePanel=null;
    };
  }

  function openModule(id,source) {
    const module=modules.find(item=>item.id===id);
    if(module.topic){PVTopics.open(module.topic,source);return;}
    showPanelDialog(module.label,source);
    const container=document.createElement('div');container.className='module-layout';
    byId('navigationDialogBody').appendChild(container);
    moveInto(document.querySelector(module.panel),container);
    const notes={
      heat:['每格是一小时', '颜色表示该小时内可分析采样点的平均正向相对偏差，灰格表示无可用参考。点击色格可以定位日期和小时，再查看对应回放。'],
      distribution:['同辐照条件下比较出力', '功率除以装机容量后绘制分布。箱体为25%—75%分位，须线为10%—90%分位。点击箱体可定位该组中位附近的真实样本。'],
      rules:['条件如何触发复核', '可分析时点须同时满足有效实测、辐照至少200 W/m²、同组历史样本至少30条和参考出力至少容量5%。偏差达到阈值并持续指定时长后进入候选队列。拖动阈值或修改连续时长，将重新计算当前站点及专题依据。'],
      timeline:['月份与分析覆盖', '柱高为每月候选事件的累计时长。点击月份可同步调整分析范围，灰色月份需要先检查数据和参考覆盖。'],
      metrics:['指标与复核依据', '估计差额仅在候选事件时段内，将历史参考减实测功率的正差乘以0.25小时累加；它用于复核排序，不能直接视为实际损失。参考覆盖率的分母为有效辐照至少200 W/m²的时点，分子为满足全部分析前提的时点。']
    };
    const aside=document.createElement('aside');aside.className='module-explanation';
    aside.innerHTML=`<h3>${notes[id][0]}</h3><p>${notes[id][1]}</p><p id="moduleSelection">${scopeLabel()} · ${S.day}</p>`;
    const action=document.createElement('button');
    action.textContent=id==='rules'?'查看重新计算的复核队列 ↗':'查看所选时段回放 ↗';
    action.onclick=()=>{moduleDialog.close();PVTopics.open(id==='rules'?'queue':'replay',source);};
    aside.appendChild(action);container.appendChild(aside);
    requestAnimationFrame(drawCharts);
  }

  function updateOverviewLabels() {
    if(view!=='overview')return;
    byId('contextInfo').textContent=`${letter(S.site)} · ${siteName(S.site)} · ${S.year} 年`;
    const legend=document.querySelector('.radial-legend');
    legend.innerHTML='<span><i class="ring-key"></i> 内环 · 全年参考覆盖率</span><span><i class="bar-key"></i> 外柱 · 月候选时长占比</span><span>点击月份联动</span>';
  }

  function renderSingleRadial() {
    if(!ready)return;
    const coverage=data().summary.daylight?data().summary.coverage:null;
    let drawing=`<svg viewBox="0 0 640 540" role="group" aria-label="${escapeHTML(siteName(S.site))}全年运行概览"><circle cx="320" cy="255" r="112" fill="#f7fbf6" stroke="#d3e2d8"/><circle cx="320" cy="255" r="122" fill="none" stroke="#e0eae5" stroke-width="8"/>`;
    if(coverage) drawing+=`<path d="${sectorPath(320,255,118,126,-Math.PI/2,-Math.PI/2+Math.min(.99999,coverage)*Math.PI*2)}" fill="${color()}"/>`;
    annual[S.site].months.forEach((month,index)=>{
      const angle=-Math.PI/2+index*Math.PI/6;
      const ratio=month.eligible?month.hours/(month.eligible*.25):0;
      const selected=S.month===String(index+1),label=position(203,angle,320,255);
      drawing+=`<g class="single-month" role="button" tabindex="0" data-single-month="${index+1}" aria-label="选择${index+1}月"><path d="${sectorPath(320,255,143,185,angle-.22,angle+.22)}" fill="${selected?color():'#e5eee9'}" fill-opacity="${selected?.14:.65}"/><path d="${sectorPath(320,255,143,145+ratio*40,angle-.22,angle+.22)}" fill="${month.eligible?color():'#b4c4ba'}"/>${pointText(label.x,label.y+5,(index+1)+'月',15,selected?color():'#738d82')}<title>${index+1}月 · 候选 ${fmt(month.hours)} 小时 / 可分析 ${fmt(month.eligible*.25)} 小时 · ${month.eligible?fmt(ratio*100)+'%':'参考不足'}</title></g>`;
    });
    drawing+=`${pointText(320,196,'当前分析站点',13,'#75928a')}${pointText(320,242,letter(S.site),40,color(),'font-weight="600"')}${pointText(320,269,shortName(S.site),15)}${pointText(320,291,scopeLabel()+' · '+fmt(data().summary.capacity)+' MW',12,'#779188')}${pointText(320,323,scopeStats.eligible?fmt(candidates.length,0)+' 起':'参考不足',25)}${pointText(320,345,'候选复核事件',12,'#78958a')}${pointText(320,498,'全年参考覆盖 '+(coverage===null?'不足':fmt(coverage*100)+'%'),15,'#6d8b80')}</svg>`;
    byId('radial').innerHTML=drawing;
    byId('radial').querySelectorAll('[data-single-month]').forEach(node=>activate(node,()=>chooseMonth(node.dataset.singleMonth)));
  }

  function onRefresh() {
    if(!ready)return;
    if(transition&&transition.catalog!==catalogKey()) {
      transition=null;busy=false;screen.removeAttribute('aria-busy');
      byId('returnGhost')?.remove();
      orbitAngle=0;orbitMorph=0;orbitElapsed=0;
    }
    if(locked!==null&&S.site!==locked)locked=S.site;
    updateContext();updateOverviewLabels();
    if(moduleDialog.open) {
      byId('navigationDialogContext').textContent=`${letter(S.site)} · ${siteName(S.site)} · ${scopeLabel()}`;
      if(byId('moduleSelection'))byId('moduleSelection').textContent=`${scopeLabel()} · ${S.day}`;
    }
    if(busy)return;
    if(view==='station')drawStation();
    if(view==='controls')drawControls();
    if(view==='orbit')drawOrbit();
  }

  function animate(now) {
    requestAnimationFrame(animate);
    if(view!=='orbit'||document.hidden||now-frameTime<32)return;
    const elapsed=frameTime?Math.min(100,now-frameTime):0;
    frameTime=now;
    if(transition) {
      const fraction=clamp((now-transition.start)/transition.duration);
      const progress=ease(fraction);
      if(transition.kind==='return') {
        paintOrbit(0,0,1-progress);
        byId('orbitCoreText').style.opacity=String(ease(clamp((fraction-.55)/.45)));
        stage.querySelectorAll('.orbit-label').forEach(label=>label.style.opacity=String(ease(clamp((fraction-.58)/.35))));
        const ghost=byId('returnGhost');
        if(ghost) {
          ghost.style.opacity=String(1-ease(clamp(fraction/.72)));
          ghost.setAttribute('transform',`translate(500 410) scale(${1-.5*progress}) translate(-500 -410)`);
          ghost.querySelectorAll('text').forEach(text=>text.style.opacity=String(1-ease(clamp(fraction/.3))));
        }
        if(fraction>=1)finishTransition();
        return;
      }
      paintOrbit(transition.angle,transition.morph,progress);
      if(progress>=1)finishTransition();
      return;
    }
    if(!reducedMotion.matches)orbitElapsed+=elapsed;
    const phase=orbitElapsed%settings.morphCycleMs/settings.morphCycleMs*16000;
    let morph=phase<2500?0:phase<6500?ease((phase-2500)/4000):phase<9000?1:phase<13000?1-ease((phase-9000)/4000):0;
    if(!layoutFor(visibleSites().length).canMorph||reducedMotion.matches)morph=0;
    orbitAngle=reducedMotion.matches?0:orbitElapsed/settings.orbitCycleMs*Math.PI*2;
    orbitMorph=morph;paintOrbit(orbitAngle,morph);
  }

  copyAmbient(byId('globalBackdrop'),'global-');
  document.querySelectorAll('dialog').forEach((dialog,index)=>{
    const backdrop=document.createElement('div');backdrop.className='dialog-ambient';backdrop.setAttribute('aria-hidden','true');
    copyAmbient(backdrop,`dialog${index}-`);dialog.prepend(backdrop);
  });
  byId('navigationHome').onclick=()=>{if(!busy)byId('homeOpen').click();};
  byId('navigationBack').onclick=showOrbit;
  byId('overviewBack').onclick=backToStation;
  byId('navigationPrevious').onclick=()=>{if(!busy&&page>0){page--;drawOrbit();}};
  byId('navigationNext').onclick=()=>{if(!busy&&page+1<pageCount()){page++;drawOrbit();}};
  byId('navigationDialogClose').onclick=()=>moduleDialog.close();
  moduleDialog.addEventListener('close',()=>{
    restorePanel?.();
    hideTip();document.body.appendChild(byId('tooltip'));
    drawCharts();PVExperience.interact();
    const target=dialogOpener?.isConnected?dialogOpener:stage.querySelector('[role=button]');
    focusDestination(target);
  });
  for(const id of ['methods','importDialog'])byId(id).addEventListener('close',()=>{
    PVExperience.interact();
    if(view==='controls')focusDestination(stage.querySelector(`[data-control="${id==='methods'?'methods':'import'}"]`));
  });
  window.addEventListener('resize',()=>{
    const graphic=stage.querySelector('svg');
    if(graphic)graphic.setAttribute('viewBox',innerWidth<600?'110 0 780 820':'0 0 1000 820');
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!document.querySelector('dialog[open]')&&!busy&&(view==='station'||view==='controls'))showOrbit();
  });
  document.addEventListener('pointerdown',()=>{
    keyboardMode=false;document.documentElement.dataset.navigationInput='pointer';
  },true);
  document.addEventListener('keydown',event=>{
    if(['Tab','Enter',' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)){
      keyboardMode=true;document.documentElement.dataset.navigationInput='keyboard';
    }
  },true);
  reducedMotion.addEventListener('change',()=>{
    if(!reducedMotion.matches||view!=='orbit')return;
    if(transition){finishTransition();return;}
    orbitAngle=0;orbitMorph=0;paintOrbit(0,0);
  });
  window.PVNavigation={
    enter(){setView('orbit');locked=null;drawOrbit();focusDestination(byId('orbitCore'));},
    onHome(){transition=null;busy=false;locked=null;screen.removeAttribute('aria-busy');byId('returnGhost')?.remove();setView('launch');},
    onRefresh,renderSingleRadial,
    getSettings:()=>({...settings}),
    getLayout:()=>({total:PV_SUMMARY.length,page:page+1,pages:pageCount(),maxPerPage:settings.maxPerPage,stationIds:visibleSites().map(site=>site.id),...layoutFor(visibleSites().length)}),
    configure(options={}){
      if(busy)throw new Error('请等待当前过渡结束后调整导航设置。');
      if(!options||typeof options!=='object'||Array.isArray(options))throw new Error('导航设置必须为参数对象。');
      for(const [key,value] of Object.entries(options)){
        const bounds=limits[key];
        if(!Object.hasOwn(limits,key)||typeof value!=='number'||!Number.isFinite(value)||value<bounds[0]||value>bounds[1]||(key==='maxPerPage'&&!Number.isInteger(value)))throw new Error('导航参数无效：'+key);
      }
      const firstIndex=page*settings.maxPerPage;
      settings={...settings,...options};page=Math.min(Math.floor(firstIndex/settings.maxPerPage),pageCount()-1);
      orbitElapsed=0;orbitAngle=0;orbitMorph=0;
      if(view==='orbit')drawOrbit();
      return {...settings};
    },
    isSingleStation:()=>view==='overview',
    lockedSite:()=>locked,
    canPlayback:()=>view==='overview',
    playbackSites:()=>locked!==null?[PV_DATA[locked].summary]:PV_SUMMARY
  };
  requestAnimationFrame(animate);
})();
