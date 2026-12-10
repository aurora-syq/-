'use strict';
(function () {
  const element = id => document.getElementById(id);
  const statistics = PVResearch;
  const dialog = element('topicDialog');
  const body = element('topicBody');
  const validationCache = new WeakMap();
  const referenceLoads = new Map();
  const titles = {replay: '出力与气象回放', weather: '气象与历史参考', queue: '候选复核比较'};
  let context = null;
  let topic = 'replay';
  let point = 0;
  let selectedStarts = new Set();
  let queuePage = 0;
  let sortBy = 'gap';
  let opener = null;
  let originalScroll = [0, 0];
  let reference = null;
  let referenceError = false;

  const time = index => PVEngine.stamp(index, context.year);
  const dayStart = () => Math.floor(point / 96) * 96;
  const number = (value, digits = 1) => fmt(value, digits);
  const currentRow = () => context.dataset.rows[point];
  const allEvents = () => PVEngine.events(context.dataset.rows, context.threshold, context.slots, ...context.range);
  const selectedEvent = () => context.events.find(event => point >= event.start && point <= event.end);
  const card = (title, content, extra = '') => `<section class="topic-card ${extra}"><h3>${title}</h3>${content}</section>`;
  const empty = text => `<p class="topic-empty">${text}</p>`;
  const stat = (title, value, unit = '') => `<div><span>${title}</span><strong>${value}<small>${unit}</small></strong></div>`;
  const svg = (content, height, label) => `<div class="topic-chart"><svg viewBox="0 0 900 ${height}" role="img" aria-label="${label}">${content}</svg></div>`;
  const text = (x, y, content, anchor = 'start', color = '#607d96') => `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${color}">${content}</text>`;

  function axes(maximum, height = 260, unit = 'MW') {
    let result = text(60, 20, unit);
    for (let i = 0; i <= 4; i++) {
      const y = 35 + (height - 80) * i / 4;
      result += `<path d="M 65 ${y} H 865" stroke="#e0eaf2"/>${text(55, y + 5, number(maximum * (4 - i) / 4), 'end')}`;
    }
    return result;
  }

  function open(kind, target) {
    if (!ready) return;
    opener = target;
    originalScroll = [scrollX, scrollY];
    context = {dataset: data(), year: S.year, site: S.site, month: S.month, threshold: S.threshold, slots: S.slots, budget: S.budget, range: range(S.month)};
    context.events = allEvents().sort((a, b) => b.gap - a.gap);
    point = Math.max(context.range[0], Math.min(context.range[1] - 1, dayIndex(S.day) + (S.hover ?? 48)));
    selectedStarts = new Set(context.events.slice(0, 3).map(event => event.start));
    queuePage = 0;
    sortBy = 'gap';
    reference = context.dataset.referenceDetail || window.PV_REFERENCE[context.site] || null;
    referenceError = false;
    topic = kind;
    document.body.classList.add('topic-reading');
    dialog.showModal();
    PVExperience.interact();
    render();
    loadReference();
  }

  async function loadReference() {
    if (reference || context.dataset.summary.imported) return;
    const activeContext = context;
    body.setAttribute('aria-busy', 'true');
    try {
      if (!referenceLoads.has(context.site)) {
        const site = context.site;
        referenceLoads.set(site, new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = `data/reference${site}.js`;
          script.onload = () => window.PV_REFERENCE[site] ? resolve(window.PV_REFERENCE[site]) : reject(new Error('参考样本未就绪'));
          script.onerror = () => { referenceLoads.delete(site); script.remove(); reject(new Error('参考样本载入失败')); };
          document.body.appendChild(script);
        }));
      }
      const result = await referenceLoads.get(context.site);
      if (context === activeContext && dialog.open) { reference = result; render(); }
    } catch {
      if (context === activeContext && dialog.open) { referenceError = true; render(); }
    } finally { body.removeAttribute('aria-busy'); }
  }

  function render() {
    const focusId = document.activeElement?.id;
    const scroll = body.scrollTop;
    element('topicTitle').textContent = titles[topic];
    const summary = context.dataset.summary;
    element('topicContext').textContent = `${letter(context.site)} · ${summary.name} · ${context.year} 年${context.month === 'all' ? '全年' : context.month + '月'} · 偏差 ≥ ${Math.round(context.threshold * 100)}% / 连续 ≥ ${context.slots * 15} 分钟`;
    document.querySelectorAll('[data-topic-tab]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.topicTab === topic)));
    body.innerHTML = topic === 'replay' ? replayView() : topic === 'weather' ? weatherView() : queueView();
    bindControls();
    body.scrollTop = scroll;
    if (focusId) element(focusId)?.focus({preventScroll: true});
  }

  function switchTopic(kind) { topic = kind; body.scrollTop = 0; render(); }
  function setPoint(index) {
    point = Math.max(context.range[0], Math.min(context.range[1] - 1, index));
    render();
  }
  function pointControl() {
    return `<div class="topic-point-control"><label>采样时刻 <input id="topicPoint" type="range" min="0" max="95" step="1" value="${point % 96}"></label><output>${time(point)}</output></div>`;
  }
  function eventControls() {
    return `<div class="topic-controls"><label>回放日期 <input id="topicDate" type="date" value="${time(point).slice(0,10)}" min="${time(context.range[0]).slice(0,10)}" max="${time(context.range[1]-1).slice(0,10)}"></label><label>候选事件 <select id="topicEvent"><option value="">选择范围内的事件</option>${context.events.map(event => `<option value="${event.start}" ${selectedEvent()?.start === event.start ? 'selected' : ''}>${time(event.start)} · ${number(event.gap)} MWh</option>`).join('')}</select></label></div>`;
  }
  function dailyChart() {
    const start = dayStart();
    const rows = context.dataset.rows.slice(start, start + 96);
    const maximum = Math.max(1, ...rows.flatMap(row => [row[0], row[3], row[6]].filter(statistics.finite))) * 1.12;
    const x = slot => 65 + slot / 95 * 800;
    const y = value => 215 - value / maximum * 180;
    let drawing = axes(maximum);
    // Each adjacent pair is drawn independently, preserving missing-data gaps.
    for (let i = 1; i < rows.length; i++) {
      const previous = rows[i-1], row = rows[i];
      if ([previous[5], previous[6], row[5], row[6]].every(statistics.finite)) {
        drawing += `<path d="M ${x(i-1)} ${y(previous[5])} L ${x(i-1)} ${y(previous[6])} L ${x(i)} ${y(row[6])} L ${x(i)} ${y(row[5])} Z" fill="#dcebdc" opacity=".8"/>`;
      }
      for (const [column, color, dash] of [[0,'#167cce',''],[3,'#e38336','6 4']]) {
        if (statistics.finite(previous[column]) && statistics.finite(row[column])) drawing += `<path d="M ${x(i-1)} ${y(previous[column])} L ${x(i)} ${y(row[column])}" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="${dash}"/>`;
      }
    }
    for (const slot of [0,24,48,72,95]) drawing += text(x(slot), 245, `${String(Math.floor(slot/4)).padStart(2,'0')}:${slot%4?'45':'00'}`, 'middle');
    drawing += `<path d="M ${x(point%96)} 30 V 217" stroke="#345876" stroke-dasharray="3 4"/>`;
    for (let slot = 0; slot < 96; slot++) drawing += `<rect data-point="${start+slot}" x="${x(slot)-4.2}" y="30" width="8.5" height="188" fill="transparent"><title>${time(start+slot)} · 实测 ${number(rows[slot][0])} MW · 辐照 ${number(rows[slot][1])} W/m²</title></rect>`;
    return svg(drawing, 265, '日内实测、历史中位数及历史四分位带，点击曲线区域定位采样');
  }
  function irradianceChart() {
    const start = dayStart();
    const rows = context.dataset.rows.slice(start, start + 96);
    const maximum = Math.max(200, ...rows.map(row => row[1]).filter(statistics.finite)) * 1.1;
    let drawing = axes(maximum, 155, '同期辐照 W/m²');
    for (let slot = 1; slot < rows.length; slot++) {
      if (!statistics.finite(rows[slot - 1][1]) || !statistics.finite(rows[slot][1])) continue;
      drawing += `<path d="M ${65+(slot-1)/95*800} ${110-rows[slot-1][1]/maximum*75} L ${65+slot/95*800} ${110-rows[slot][1]/maximum*75}" fill="none" stroke="#ae8b24" stroke-width="2"/>`;
    }
    drawing += `<path d="M ${65+point%96/95*800} 30 V 112" stroke="#345876" stroke-dasharray="3 4"/>`;
    for (const slot of [0,24,48,72,95]) drawing += text(65+slot/95*800,140,`${String(Math.floor(slot/4)).padStart(2,'0')}:${slot%4?'45':'00'}`,'middle');
    return svg(drawing,160,'与功率共用时间轴的实测辐照曲线');
  }
  function triggerChart() {
    const start = dayStart();
    const thresholds = [...new Set([.15,.25,.35,.45,context.threshold])].sort((a,b)=>a-b);
    let drawing = '';
    thresholds.forEach((threshold, line) => {
      const events = PVEngine.events(context.dataset.rows, threshold, context.slots, ...context.range);
      const active = threshold === context.threshold;
      drawing += text(58, 30 + line*35, Math.round(threshold*100)+'%', 'end', active ? '#167cce' : '#607d96');
      for (let slot=0; slot<96; slot++) {
        const index=start+slot, row=context.dataset.rows[index];
        const hit=row[7] && (row[3]-row[0])/row[3]>=threshold;
        const admitted=hit && events.some(event=>index>=event.start&&index<=event.end);
        const fill=admitted?'#e78a42':hit?'#f6d8b7':row[7]?'#c3dcdf':'#e7edf1';
        drawing += `<rect data-point="${index}" x="${65+slot*8.33}" y="${13+line*35}" width="7.7" height="22" rx="2" fill="${fill}"><title>${time(index)} · ${admitted?'形成候选事件':hit?'达到偏差阈值，持续时间不足':row[7]?'可分析，未达偏差阈值':'未满足参考前提'}</title></rect>`;
      }
    });
    return svg(drawing, 30+thresholds.length*35, '不同偏差阈值下逐时段触发与连续事件对比');
  }
  function pointEvidence() {
    const row=currentRow(), summary=context.dataset.summary;
    const deficit=statistics.finite(row[0])&&statistics.finite(row[3])&&row[3]>0?(row[3]-row[0])/row[3]:null;
    const event=selectedEvent();
    const reason=statistics.reasons(row,summary.capacity,summary.temperatureModel);
    const status=!row[7]?'该时点未满足分析前提':deficit<context.threshold?'该时点未达到偏差阈值':event?'该时点属于连续候选事件':'达到偏差阈值，连续时长未达到条件';
    return `<p class="topic-verdict">${status}</p><dl class="topic-facts"><dt>实测 / 参考</dt><dd>${number(row[0])} / ${number(row[3])} MW</dd><dt>辐照 / 气温</dt><dd>${number(row[1])} W/m² / ${number(row[2])} °C</dd><dt>相对偏差</dt><dd>${deficit===null?'—':number(deficit*100)+'%'}</dd><dt>同组参考样本</dt><dd>${number(row[4],0)} 条</dd></dl><ul class="topic-checks">${reason.map(([label,pass])=>`<li class="${pass?'pass':'fail'}">${pass?'✓':'○'} ${label}</li>`).join('')}</ul><button data-related="weather">查看这组历史观测 ↗</button>`;
  }
  function replayView() {
    const event=selectedEvent();
    return `${eventControls()}<div class="topic-grid"><div>${card('日内出力与历史分布', '<p class="topic-legend"><span class="blue">━ 实测</span><span class="orange">┄ 历史中位数</span><span>▰ 同组历史 25%—75% 分位</span></p>'+dailyChart()+irradianceChart()+pointControl()+'<p class="topic-note">阴影表示同组历史观测的中间 50% 范围。点击图或拖动时间滑块查看逐点依据。</p>')}${card('阈值变化怎样影响事件',triggerChart()+'<p class="topic-legend"><span>🟠 连续候选事件</span><span>浅橙 · 偏差达标但时长不足</span><span>青灰 · 可分析</span><span>浅灰 · 前提不足</span></p><p class="topic-note">所有行采用当前持续时长条件，并按当前全年或月份范围识别。改变阈值可能使连续片段分裂。</p>')}</div><aside>${card('当前采样的触发依据',pointEvidence())}${card('选中事件的累计量',event?`<div class="topic-stats">${stat('累计时段',event.count*15,'分钟')}${stat('估计差额',number(event.gap),'MWh')}</div><p>${time(event.start)} 至 ${time(event.end)} 为首末采样时点，共 ${event.count} 条记录，每条按 15 分钟累计。</p><p class="topic-formula">Σ（历史参考 − 实测功率）× 0.25 h</p><p class="topic-note">用于历史复核排序。实际损失与成因需要调度记录、告警和工单佐证。</p><button data-related="queue">比较复核优先级 ↗</button>`:empty('当前采样未落在候选事件内，可选择另一事件或检查参考条件。'))}</aside></div>`;
  }

  function currentGroup() {
    if (!reference) return [];
    return [...(reference.groups[reference.rowKeys[point]] || [])].sort((a,b)=>a[0].localeCompare(b[0]));
  }
  function histogram(samples) {
    if (!samples.length) return empty('当前气象组合没有可用历史样本。');
    const description=statistics.describe(samples), row=currentRow();
    const maxPower=Math.max(1,...description.powers, row[0]??0)*1.07;
    const counts=Array(20).fill(0);
    for(const value of description.powers) counts[Math.min(19,Math.floor(value/maxPower*20))]++;
    const maxCount=Math.max(1,...counts);
    let drawing=axes(maxCount,260,'样本数');
    counts.forEach((count,index)=>{const height=count/maxCount*180;drawing+=`<rect x="${65+index*40}" y="${215-height}" width="37" height="${height}" rx="2" fill="#91bdcf"><title>${number(index/20*maxPower)}—${number((index+1)/20*maxPower)} MW · ${count} 条</title></rect>`;});
    for(const [value,color,label,offset] of [[row[0],'#167cce','实测',0],[description.median,'#d97e30','中位数',18]]) {
      if(statistics.finite(value)) drawing+=`<path d="M ${65+value/maxPower*800} 30 V 215" stroke="${color}" stroke-width="2" stroke-dasharray="4 3"/>${text(Math.min(790,65+value/maxPower*800+5),28+offset,label+' '+number(value),'start',color)}`;
    }
    for(let i=0;i<=4;i++) drawing+=text(65+i*200,245,number(maxPower*i/4),'middle');
    return svg(drawing,275,'同组历史功率直方图及当前实测位置')+'<p class="topic-note">横轴为功率 MW，直方图统计全部同组历史观测。</p>';
  }
  function monthBars(values, label, unit) {
    const maximum=Math.max(1,...values.filter(statistics.finite));
    let drawing=axes(maximum,210,unit);
    values.forEach((value,index)=>{
      const height=(value??0)/maximum*130;
      drawing+=`<rect x="${75+index*66}" y="${165-height}" width="39" height="${height}" rx="3" fill="#74a7ca"/>${text(94+index*66,193,(index+1)+'月','middle')}${text(94+index*66,155-height,value===null?'—':number(value),'middle')}`;
    });
    return svg(drawing,218,label);
  }
  function weatherView() {
    const row=currentRow();
    if (!reference) return eventControls()+card('历史样本', empty(referenceError?'历史样本文件载入失败，请检查 data 文件夹。':'正在读取历史样本…')+(referenceError?'<button id="referenceRetry">重新读取</button>':''));
    const samples=currentGroup(), description=statistics.describe(samples);
    if(!validationCache.has(reference)) validationCache.set(reference,statistics.validation(reference,context.dataset.summary.capacity));
    const audit=validationCache.get(reference);
    const key=reference.rowKeys[point];
    const bins=key?key.split('|').map(Number):null;
    const binLabel=bins?`辐照 ${bins[0]*100}—${bins[0]*100+100} W/m²${context.dataset.summary.temperatureModel?' · 气温 '+bins[1]*10+'—'+(bins[1]*10+10)+' °C':''}（左闭右开）`:'当前气象字段不足';
    const below=samples.length&&statistics.finite(row[0])?samples.filter(sample=>sample[1]<row[0]).length/samples.length:null;
    return `${eventControls()}${pointControl()}<div class="topic-grid"><div>${card('同气象条件下的历史出力',`<p>${reference.year} 年 · ${binLabel}</p>${histogram(samples)}<div class="topic-stats">${stat('历史样本',description.count,'条')}${stat('覆盖日期',description.days,'天')}${stat('历史四分位范围',samples.length?number(description.q25)+'—'+number(description.q75):'—','MW')}</div>`)}${card('这些参考样本来自哪些月份',monthBars(description.months,'当前气象组历史样本的月份分布','条')+'<p class="topic-note">样本数与覆盖天数共同显示历史依据的分布。相邻时刻可能高度相关。</p>')}${card('参考年逐月留出检验',monthBars(audit.months.map(month=>month.tested?month.absoluteError/month.tested:null),'各留出月份平均绝对误差','MAE / MW')+`<div class="topic-stats">${stat('平均绝对误差',number(audit.mae),'MW')}${stat('误差 / 装机容量',audit.mae===null?'—':number(audit.mae/context.dataset.summary.capacity*100),'%')}${stat('检验覆盖率',audit.coverage===null?'—':number(audit.coverage*100),'%')}</div><p class="topic-note">每次移除参考年的一个整月，使用其余月份的同组中位数检验该月。训练组须 ≥ 30 条且中位数 ≥ 容量 5%。分组方式固定为当前模型，${audit.tested} / ${audit.total} 条建模样本获得有效检验。空白月份表示无法检验。误差反映分组参考与历史观测的偏离。</p>`)}</div><aside>${card('当前观测在历史中的位置',`<p class="topic-verdict">${below===null?'当前样本无法比较':number(below*100)+'% 的同组历史功率低于当前实测'}</p><dl class="topic-facts"><dt>当前时刻</dt><dd>${time(point)}</dd><dt>实测功率</dt><dd>${number(row[0])} MW</dd><dt>历史中位数</dt><dd>${number(description.median)} MW</dd><dt>参与事件判断</dt><dd>${row[7]?'满足参考前提':'参考前提不足'}</dd></dl><p class="topic-note">历史位置为样本中的经验比例。分布的宽窄可帮助判断参考的离散程度。</p><button data-related="replay">查看连续触发依据 ↗</button>`)}${card('历史观测明细', samples.length?`<p class="topic-note">按日期显示前 12 条，完整同组记录可导出。</p><div class="topic-table"><table><thead><tr><th>参考年时刻</th><th>功率 MW</th><th>辐照 W/m²</th></tr></thead><tbody>${samples.slice(0,12).map(sample=>`<tr><td>${sample[0]}</td><td>${number(sample[1])}</td><td>${number(sample[2])}</td></tr>`).join('')}</tbody></table></div><button id="exportSamples">导出同组历史样本</button>`:empty('请检查当前辐照、气温或参考年记录。'))}</aside></div>`;
  }

  function advice(event) {
    if (!event) return '当前范围没有候选事件。先核对数据覆盖与参考条件。';
    return `偏差 ≥ ${Math.round(context.threshold*100)}% 且连续 ${event.count*15} 分钟，满足当前 ${context.slots*15} 分钟条件。先核对 ${time(event.start)} 至 ${time(event.end+1)} 的调度、限发和检修记录。若存在对应记录，记录其解释；若无对应记录，继续比对同期逆变器、汇流箱告警及计量记录。`;
  }
  function sortedEvents() {
    return [...context.events].sort((a,b)=>sortBy==='duration'?b.count-a.count||b.gap-a.gap:b.gap-a.gap);
  }
  function queueScatter(events) {
    if(!events.length) return empty('当前条件下没有候选事件。');
    const maxHours=Math.max(...events.map(event=>event.count*.25))*1.1;
    const maxGap=Math.max(...events.map(event=>event.gap))*1.1;
    let drawing=axes(maxGap,260,'估计差额 MWh');
    events.forEach(event=>{const chosen=selectedStarts.has(event.start);drawing+=`<circle data-queue-point="${event.start}" cx="${65+event.count*.25/maxHours*800}" cy="${215-event.gap/maxGap*180}" r="${chosen?7:4}" fill="${chosen?'#e48135':'#6ea7ca'}" fill-opacity="${chosen?1:.55}" stroke="${chosen?'#ad5d21':'none'}"><title>${time(event.start)} · ${number(event.count*.25)} h · ${number(event.gap)} MWh</title></circle>`;});
    for(let i=0;i<=4;i++) drawing+=text(65+i*200,245,number(maxHours*i/4),'middle');
    return svg(drawing,270,'事件持续时间与估计差额散点图，点击点选择比较')+'<p class="topic-note">横轴为持续时间 h，橙色为比较中的事件，最多选择 3 起。点击圆点或勾选表格加入比较。</p>';
  }
  function queueView() {
    const events=sortedEvents();
    const maxPage=Math.max(0,Math.ceil(events.length/8)-1);
    queuePage=Math.min(queuePage,maxPage);
    const selected=events.filter(event=>selectedStarts.has(event.start));
    const eligible=context.dataset.rows.slice(...context.range).filter(row=>row[7]).length;
    if(!eligible) return card('优先复核数据可用性',`<p class="topic-verdict">当前范围没有满足参考条件的时点</p><p>先核对辐照字段单位、量程和采集链路，再核对功率缺测及参考年覆盖。</p>${context.site===3&&context.year===2020&&!context.dataset.summary.imported?'<p>C 站样例的辐照字段存在已知异常，应优先核对原始采集记录。</p>':''}<button data-related="replay">查看逐点前提 ↗</button>`);
    return `<div class="topic-controls"><label>排序依据 <select id="topicSort"><option value="gap" ${sortBy==='gap'?'selected':''}>估计差额从高到低</option><option value="duration" ${sortBy==='duration'?'selected':''}>持续时长从长到短</option></select></label><label>本次复核名额 <select id="topicBudget">${[1,3,5,10].map(value=>`<option ${context.budget===value?'selected':''}>${value}</option>`).join('')}</select></label><button id="exportPlan" ${events.length?'':'disabled'}>导出当前排序建议表</button></div><div class="topic-grid"><div>${card('事件比较',queueScatter(events))}${card('范围内的复核排序',`<p>共 ${events.length} 起 · 前 ${Math.min(context.budget,events.length)} 起进入本次建议清单</p><div class="topic-table"><table><thead><tr><th>比较</th><th>首采样时刻</th><th>时长 min</th><th>差额 MWh</th><th>历史最少样本</th><th>排序</th></tr></thead><tbody>${events.slice(queuePage*8,queuePage*8+8).map((event,index)=>`<tr class="${queuePage*8+index<context.budget?'priority-row':''}"><td><input type="checkbox" data-compare="${event.start}" aria-label="比较 ${time(event.start)}" ${selectedStarts.has(event.start)?'checked':''} ${!selectedStarts.has(event.start)&&selectedStarts.size>=3?'disabled':''}></td><td><button data-inspect="${event.start}">${time(event.start)}</button></td><td>${event.count*15}</td><td>${number(event.gap)}</td><td>${event.minSamples}</td><td>${queuePage*8+index+1<=context.budget?'优先':'候补'} ${queuePage*8+index+1}</td></tr>`).join('')}</tbody></table></div><div class="topic-pagination"><button id="topicQueuePrev" ${queuePage===0?'disabled':''}>上一页</button><span>${queuePage+1} / ${maxPage+1}</span><button id="topicQueueNext" ${queuePage>=maxPage?'disabled':''}>下一页</button></div>`)}${card('触发后如何开展核查',`<ol class="topic-actions"><li>依据持续偏差筛选时段，并检查历史样本及气象记录。</li><li>按建议表的时间范围核对限发、调度和检修记录。</li><li>运行记录无法解释时，对照设备告警、计量记录和现场工单。</li><li>记录核查结论与证据，供后续调整规则和评估识别效果。</li></ol>`)}</div><aside>${card('并排复核的事件', selected.length?selected.map(event=>`<article class="topic-comparison"><h4>${time(event.start)}</h4><div class="topic-stats">${stat('估计差额',number(event.gap),'MWh')}${stat('差额 / 参考电量',number((1-event.power/event.reference)*100),'%')}</div><p>持续 ${event.count*15} 分钟 · 同组历史最少 ${event.minSamples} 条</p><p>${advice(event)}</p><button data-inspect="${event.start}">查看曲线与触发依据 ↗</button></article>`).join(''):empty('从表格中选择至多 3 起事件比较。'))}${card('排序的含义',`<p>${sortBy==='gap'?'按正向参考功率差的累计量确定复核顺序。':'按持续时长确定复核顺序，同长度按估计差额排序。'}</p><p class="topic-note">参考样本量单独展示。现场成因、检修费用和可恢复电量仍需运行记录支持。</p>`)}</aside></div>`;
  }

  function downloadCSV(name, rows) {
    const quote = value => {
      const content = typeof value === 'string' && /^[=+@\-\t\r]/.test(value) ? "'" + value : String(value ?? '');
      return '"' + content.replaceAll('"', '""') + '"';
    };
    const content='\ufeff'+rows.map(row=>row.map(quote).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
    const anchor=document.createElement('a'); anchor.href=url; anchor.download=name; anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function bindControls() {
    body.querySelectorAll('[data-related]').forEach(button=>button.onclick=()=>switchTopic(button.dataset.related));
    body.querySelectorAll('[data-point]').forEach(shape=>shape.onclick=()=>setPoint(Number(shape.dataset.point)));
    const slider=element('topicPoint');
    if(slider) {
      slider.oninput=()=>{slider.closest('.topic-point-control').querySelector('output').textContent=time(dayStart()+Number(slider.value));};
      slider.onchange=()=>setPoint(dayStart()+Number(slider.value));
    }
    const date=element('topicDate');
    if(date) date.onchange=()=>{const index=(Date.parse(date.value+'T00:00:00Z')-Date.UTC(context.year,0,1))/900000; if(Number.isFinite(index))setPoint(index+point%96);else render();};
    const eventSelect=element('topicEvent');
    if(eventSelect) eventSelect.onchange=()=>{if(eventSelect.value!=='')setPoint(Number(eventSelect.value));};
    const retry=element('referenceRetry');
    if(retry) retry.onclick=()=>{referenceError=false;render();loadReference();};
    const exportSamples=element('exportSamples');
    if(exportSamples) exportSamples.onclick=()=>downloadCSV(`站点${context.site}_同组历史样本.csv`,[['参考时刻','功率MW','辐照W/m²','气温°C'],...currentGroup()]);
    body.querySelectorAll('[data-inspect]').forEach(button=>button.onclick=()=>{point=Number(button.dataset.inspect);switchTopic('replay');});
    function compare(start) {
      if(selectedStarts.has(start)) selectedStarts.delete(start);
      else if(selectedStarts.size<3) selectedStarts.add(start);
      render();
    }
    body.querySelectorAll('[data-compare]').forEach(input=>input.onchange=()=>compare(Number(input.dataset.compare)));
    body.querySelectorAll('[data-queue-point]').forEach(shape=>shape.onclick=()=>compare(Number(shape.dataset.queuePoint)));
    const sort=element('topicSort'); if(sort) sort.onchange=()=>{sortBy=sort.value;queuePage=0;render();};
    const budget=element('topicBudget'); if(budget) budget.onchange=()=>{context.budget=Number(budget.value);render();};
    const previous=element('topicQueuePrev'); if(previous) previous.onclick=()=>{queuePage--;render();};
    const next=element('topicQueueNext'); if(next) next.onclick=()=>{queuePage++;render();};
    const exportPlan=element('exportPlan');
    if(exportPlan) exportPlan.onclick=()=>downloadCSV(`站点${context.site}_复核建议表.csv`,[
      ['站点','分析年份','范围','排序依据','排名','名额分配','首采样','末采样','累计区间结束(不含)','时长min','估计差额MWh','最少历史样本','触发阈值','连续条件min','核查建议'],
      ...sortedEvents().map((event,index)=>[context.dataset.summary.name,context.year,context.month,sortBy==='gap'?'估计差额':'持续时长',index+1,index<context.budget?'优先':'候补',time(event.start),time(event.end),time(event.end+1),event.count*15,event.gap.toFixed(3),event.minSamples,context.threshold,context.slots*15,advice(event)])
    ]);
  }
  window.PVTopics = {open};
  document.querySelectorAll('[data-topic]').forEach(button=>button.onclick=()=>open(button.dataset.topic,button));
  document.querySelectorAll('[data-topic-tab]').forEach(button=>button.onclick=()=>switchTopic(button.dataset.topicTab));
  element('topicClose').textContent = '返回 ×';
  element('topicClose').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    document.body.classList.remove('topic-reading');
    PVExperience.interact();
    opener?.focus({preventScroll:true});
    window.scrollTo(...originalScroll);
  });
})();
