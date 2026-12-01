import {transactionsForPeriod, financialTotals, monthsEndingAt} from './finance-report.js';
const NAV = [
  ['dashboard','#/','Обзор','grid'],['leads','#/leads','Leads','users'],['clients','#/clients','Клиенти','users'],
  ['ai-leads','/ai-leads.html','AI клиенти','users'],['projects','#/projects','Проекти','layers'],['finance','#/finance','Финанси','chart'],['settings','#/settings','Още','settings']
];
const STAGES={lead:'Запитване',contact:'Разговор',offer:'Оферта',confirmed:'Потвърден',completed:'Завършен',lost:'Отказан'};
const LEAD_STAGES={found:'Намерен',contacted:'Писах',replied:'Отговори',conversation:'В разговор',offer:'Оферта',won:'Спечелен',lost:'Отказан'};
const TYPES=['Еднократно видео','Reels пакет','Месечен абонамент','Събитие','Спортно събитие','Продуктово видео','Друго'];
const INCOME=['Видео заснемане','Монтаж','Месечен абонамент','Събитие','Друг приход'];
const EXPENSE=['Техника','Софтуер','Транспорт','Консумативи','Подизпълнители','Реклама','Обучение','Друг разход'];
const $=(sel)=>document.querySelector(sel); const esc=(v)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>new Intl.NumberFormat('bg-BG',{style:'currency',currency:'EUR'}).format((n||0)/100);
const now=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const currentMonth=()=>now().slice(0,7); const prettyDate=d=>d?`${d.slice(8,10)}.${d.slice(5,7)}.${d.slice(0,4)}`:'—';
const eurl=x=>encodeURIComponent(x); const ref=(type,id)=>`#/${type}/${id}/edit`;
let db=null, alertText='', busy=false, filter='', leadSearch='', leadStageFilter='all', periodMode='month', periodMonth=currentMonth(), kindFilter='all';
function clientName(id){return db.clients.find(c=>c.id===id)?.name||'Без клиент'}
function projectName(id){return db.projects.find(p=>p.id===id)?.title||''}
function paid(projectId){return db.transactions.filter(t=>t.kind==='income'&&t.project_id===projectId).reduce((s,t)=>s+t.amount_cents,0)}
function pending(p){return Math.max(0,p.amount_cents-paid(p.id))}
function metric(name,value,caption,icon='↗',kind='success',featured=false){return `<div class="metric-card ${featured?'featured':''}"><div class="metric-top"><span>${name}</span><span class="metric-icon ${kind}">${icon}</span></div><div class="metric-value">${fmt(value)}</div><div class="metric-caption">${caption}</div></div>`}
function page(title,subtitle,buttons='',eyebrow='СТУДИО CRM'){return `<div class="page-heading"><div><span class="eyebrow">${eyebrow}</span><h1>${title}<span class="accent-dot">.</span></h1><p class="subheading">${subtitle}</p></div>${buttons?`<div class="heading-actions">${buttons}</div>`:''}</div>`}
function primary(url,title){return `<a class="button primary" href="${url}">＋ ${title}</a>`}
function secondary(url,title){return `<a class="button secondary" href="${url}">＋ ${title}</a>`}
function empty(title,detail=''){return `<div class="empty compact"><div class="empty-symbol">✓</div><strong>${title}</strong><span>${detail}</span></div>`}
function txList(items){return items.length?`<div class="transactions-list big-list">${items.map(t=>`<a href="${ref('finance',t.id)}" class="transaction-row"><span class="tx-icon ${t.kind}">${t.kind==='income'?'↙':'↗'}</span><span class="tx-copy"><strong>${esc(t.note||t.category)}</strong><small>${esc(t.category)} · ${esc(clientName(t.client_id))} · ${prettyDate(t.date)}</small></span><strong class="tx-amount ${t.kind}">${t.kind==='income'?'+':'−'}${fmt(t.amount_cents)}</strong><span class="row-arrow">›</span></a>`).join('')}</div>`:empty('Още няма финансови записи','Добави приход или разход, за да започнеш.')}
function headPanel(title,small,link='',text='Всички →'){return `<div class="panel-heading"><div><h2>${title}</h2><p>${small}</p></div>${link?`<a href="${link}" class="text-link">${text}</a>`:''}</div>`}

function renderPeriodSelector(){
  const monthly=periodMode==='month';
  return `<div class="period-selector">
    <div class="period-switch" role="group" aria-label="Период на финансовия отчет">
      <button type="button" class="${monthly?'selected':''}" data-period="month" aria-pressed="${monthly}">По месеци</button>
      <button type="button" class="${!monthly?'selected':''}" data-period="all" aria-pressed="${!monthly}">За всички периоди</button>
    </div>
    ${monthly?`<div class="period-month-wrap"><label for="period-month">Избери месец</label><input id="period-month" type="month" value="${esc(periodMonth)}"></div><button class="period-today" type="button" data-period="current">Този месец</button>`:`<span class="period-description">От началото на записите до момента</span>`}
  </div>`;
}
function periodText(){return periodMode==='all'?'за всички периоди':`за ${periodMonth.slice(5)}.${periodMonth.slice(0,4)}`;}
function renderOverallSnapshot(){
  const total=financialTotals(db.transactions);
  return `<section class="panel overall-snapshot">
    <div class="overall-head"><div><span class="eyebrow">ОТ НАЧАЛОТО</span><h2>Общо за всички периоди</h2></div><button class="period-open-all" type="button" data-period="all">Отвори общия отчет →</button></div>
    <div class="overall-columns"><div><span>Получени приходи</span><strong>${fmt(total.income)}</strong></div><div><span>Всички разходи</span><strong>${fmt(total.expense)}</strong></div><div><span>Нетен резултат</span><strong>${fmt(total.net)}</strong></div></div>
  </section>`;
}
function renderDashboard(){
 const tx=transactionsForPeriod(db.transactions,periodMode,periodMonth);
 const {income,expense,net}=financialTotals(tx);
 const unpaid=db.projects.filter(p=>['confirmed','completed'].includes(p.stage)&&pending(p)>0).sort((a,b)=>pending(b)-pending(a));
 const followups=db.projects.filter(p=>p.followup_date&&p.followup_date<=futureDate(7)&&!['lost','completed'].includes(p.stage)).sort((a,b)=>a.followup_date.localeCompare(b.followup_date));
 const active=db.projects.filter(p=>!['lost','completed'].includes(p.stage)); const pipeline=active.reduce((s,p)=>s+p.amount_cents,0);
 const months=monthsEndingAt(periodMode==='month'?periodMonth:currentMonth(),6);
 const graph=months.map(m=>({month:m,income:db.transactions.filter(t=>t.kind==='income'&&t.date.startsWith(m)).reduce((s,t)=>s+t.amount_cents,0),expense:db.transactions.filter(t=>t.kind==='expense'&&t.date.startsWith(m)).reduce((s,t)=>s+t.amount_cents,0)}));
 const chartMax=Math.max(1,...graph.flatMap(m=>[m.income,m.expense]));
 return `${page('Обзор','Ясна картина как вървят нещата — без таблици и хаос.',primary('#/finance/new?kind=income','Запиши плащане')+secondary('#/projects/new','Нов проект'),'ТВОЯТ БИЗНЕС НА ЕДНО МЯСТО')}
 ${renderPeriodSelector()}
 <div class="metric-grid">${metric('Получени приходи',income,'Реално получени ${periodText()}')}${metric('Разходи',expense,'Платени ${periodText()}','↘','danger')}${metric('Финансов резултат',net,'Приходи минус разходи','✦','light',true)}${metric('Очаквани плащания',unpaid.reduce((s,p)=>s+pending(p),0),'Всички потвърдени и завършени проекти','◌','purple')}</div>
 ${periodMode==='month'?renderOverallSnapshot():''}
 ${renderLeadOverview()}
 <div class="two-col main-split"><section class="panel chart-panel">${headPanel('Приходи и разходи',periodMode==='all'?'Последните 6 месеца — общият резултат е по-горе':'Шест месеца до избрания период')}<div class="chart">${graph.map(g=>`<div class="chart-col"><div class="bar-pair"><div class="bar income-bar" style="height:${Math.round(g.income/chartMax*100)}%" title="${fmt(g.income)}"></div><div class="bar expense-bar" style="height:${Math.round(g.expense/chartMax*100)}%" title="${fmt(g.expense)}"></div></div><span>${g.month.slice(5)}.${g.month.slice(2,4)}</span></div>`).join('')}</div><a href="#/finance" class="panel-link">Всички финансови записи →</a></section>
 <section class="panel focus-panel">${headPanel('Фокус сега','Какво иска внимание')}<div class="focus-stat"><div><span class="focus-label">Активни проекти / сделки</span><strong>${fmt(pipeline)}</strong></div><span class="focus-icon">↗</span></div><div class="focus-list"><div class="focus-row"><span class="mini-icon purple"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 20v-1.4a5.5 5.5 0 0 1 11 0V20"/><path d="M17 5.4a3 3 0 0 1 0 5.7M17 14a4.6 4.6 0 0 1 3.5 4.5V20"/></svg></span>Клиенти в базата<strong>${db.clients.length}</strong></div><div class="focus-row"><span class="mini-icon teal"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h6M7 17h6"/></svg></span>Активни запитвания и проекти<strong>${active.length}</strong></div><div class="focus-row"><span class="mini-icon peach">◷</span>Контакти за следващите 7 дни<strong>${followups.length}</strong></div></div><a href="#/projects" class="panel-link">Отвори проектите →</a></section></div>
 <div class="two-col secondary-split"><section class="panel list-panel">${headPanel('Следващи действия','До 7 дни и просрочени','#/projects')}${followups.length?`<div class="simple-list">${followups.slice(0,8).map(p=>`<a class="simple-row" href="${ref('projects',p.id)}"><span class="list-avatar purple">◷</span><span class="list-main"><strong>${esc(p.title)}</strong><small>${esc(clientName(p.client_id))}</small></span><span class="date-chip ${p.followup_date<now()?'overdue':''}">${prettyDate(p.followup_date).slice(0,5)}</span></a>`).join('')}</div>`:empty('Няма предстоящи контакти','Добави дата за follow-up в някой проект.')}</section>
 <section class="panel list-panel">${headPanel('За получаване','Потвърдени проекти с остатък')}${unpaid.length?`<div class="simple-list">${unpaid.slice(0,8).map(p=>`<a href="${ref('projects',p.id)}" class="simple-row"><span class="list-avatar peach">€</span><span class="list-main"><strong>${esc(p.title)}</strong><small>${esc(clientName(p.client_id))}</small></span><strong class="unpaid-amount">${fmt(pending(p))}</strong></a>`).join('')}</div>`:empty('Няма неплатени проекти','Свържи приходите с конкретните проекти.')}</section></div>
 <section class="panel latest-panel">${headPanel('Последни движения','Най-новите финансови записи','#/finance')}${txList([...db.transactions].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5))}</section>`;
}
function futureDate(days){const d=new Date();d.setDate(d.getDate()+days);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function leadProfileUrl(instagram){
 const str=String(instagram||'').trim();
 let handle=str.replace(/^@/,'');
 if(/^https?:\/\//i.test(str)){
   try{const u=new URL(str);if(!['instagram.com','www.instagram.com'].includes(u.hostname.toLowerCase()))return '';handle=u.pathname.split('/').filter(Boolean)[0]||'';}catch{return '';}
 }
 if(!/^[a-zA-Z0-9._]{1,30}$/.test(handle))return '';
 return 'https://www.instagram.com/'+handle+'/';
}
function renderLeadOverview(){
 const list=db.leads||[],active=list.filter(x=>!['won','lost'].includes(x.stage)),due=active.filter(x=>x.followup_date&&x.followup_date<=futureDate(7)).sort((a,b)=>a.followup_date.localeCompare(b.followup_date));
 const contacted=list.filter(x=>!['found','lost'].includes(x.stage)),won=list.filter(x=>x.stage==='won');
 return `<section class="panel leads-overview"><div class="panel-heading"><div><h2>Продажби и потенциални клиенти</h2><p>Проследявай комуникацията от първия DM до клиента.</p></div><a class="text-link" href="#/leads">Всички leads →</a></div>
 <div class="lead-quick-stats"><div><small>Активни</small><strong>${active.length}</strong></div><div><small>Контактувани</small><strong>${contacted.length}</strong></div><div><small>Спечелени</small><strong>${won.length}</strong></div><div><small>Follow-ups ≤7 дни</small><strong>${due.length}</strong></div></div>
 ${due.length?`<div class="simple-list">${due.slice(0,4).map(l=>`<a class="simple-row" href="${ref('leads',l.id)}"><span class="list-avatar purple">↗</span><span class="list-main"><strong>${esc(l.name)}</strong><small>${esc(LEAD_STAGES[l.stage]||l.stage)}</small></span><span class="date-chip ${l.followup_date<now()?'overdue':''}">${prettyDate(l.followup_date).slice(0,5)}</span></a>`).join('')}</div>`:'<p class="lead-overview-empty">Няма предстоящи контакти. Добави първия lead.</p>'}
 <div class="lead-overview-footer"><a class="button secondary" href="#/leads/new">＋ Нов Lead</a></div></section>`;
}
function renderLeads(){
 const all=db.leads||[],visible=all.filter(l=>(leadStageFilter==='all'||l.stage===leadStageFilter)&&(`${l.name} ${l.company} ${l.instagram} ${l.category} ${l.notes}`.toLowerCase().includes(leadSearch.toLowerCase()))).sort((a,b)=>{const aDue=a.followup_date||'9999',bDue=b.followup_date||'9999';return aDue.localeCompare(bDue)||b.created_at.localeCompare(a.created_at);});
 const active=all.filter(l=>!['won','lost'].includes(l.stage)),due=active.filter(l=>l.followup_date&&l.followup_date<=now()),contacted=all.filter(l=>!['found','lost'].includes(l.stage)),won=all.filter(l=>l.stage==='won');
 const stageTabs=[['all','Всички'],...Object.entries(LEAD_STAGES)];
 const rate=contacted.length?((won.length/contacted.length)*100).toFixed(1)+'%':'—';
 return `${page('Потенциални клиенти','Всички бизнеси, на които си писал или предстои да пишеш.',primary('#/leads/new','Нов Lead')+secondary('/ai-leads.html','AI Leads'),'SALES PIPELINE')}
 <div class="lead-metrics"><div class="panel"><span>Активни</span><strong>${active.length}</strong></div><div class="panel"><span>Изпратени / в процес</span><strong>${contacted.length}</strong></div><div class="panel"><span>За follow-up днес</span><strong class="${due.length?'danger':''}">${due.length}</strong></div><div class="panel"><span>Спечелени</span><strong>${won.length}</strong><small>Конверсия ${rate}</small></div></div>
 <section class="panel"><div class="lead-toolbar"><label class="search-box"><span>⌕</span><input id="lead-search" placeholder="Търси по бизнес, Instagram или бележки" value="${esc(leadSearch)}"></label><a class="text-link" href="/ai-leads.html">Отвори AI търсенето ↗</a></div>
 <div class="lead-filters">${stageTabs.map(([key,label])=>`<button type="button" class="lead-filter ${leadStageFilter===key?'active':''}" data-lead-filter="${key}">${esc(label)} <span>${key==='all'?all.length:all.filter(l=>l.stage===key).length}</span></button>`).join('')}</div>
 ${visible.length?`<div class="lead-grid">${visible.map(l=>{const ig=leadProfileUrl(l.instagram),dueFlag=l.followup_date&&l.followup_date<=now()&&!['won','lost'].includes(l.stage);return `<article class="lead-card"><div class="lead-card-header"><span class="lead-stage ${esc(l.stage)}">${esc(LEAD_STAGES[l.stage]||l.stage)}</span><a class="icon-button" href="${ref('leads',l.id)}" aria-label="Редактирай">✎</a></div>
 <h3>${esc(l.name)}</h3><div class="lead-subtitle">${esc([l.company&&l.company!==l.name?l.company:'',l.category].filter(Boolean).join(' · ')||'Потенциален клиент')}</div>
 <div class="lead-chips">${ig?`<a href="${esc(ig)}" target="_blank" rel="noopener noreferrer">Instagram ↗</a>`:''}${l.email?`<a href="mailto:${esc(l.email)}">Имейл ↗</a>`:''}${l.phone?`<a href="tel:${esc(l.phone)}">Позвъни ↗</a>`:''}</div>
 <div class="lead-dates"><span>Последен контакт: <b>${prettyDate(l.contact_date)}</b></span><span class="${dueFlag?'overdue':''}">Следващ контакт: <b>${prettyDate(l.followup_date)}</b>${dueFlag?' · Днес/Просрочен':''}</span></div>
 ${l.notes?`<p class="lead-note">${esc(l.notes.slice(0,180))}${l.notes.length>180?'…':''}</p>`:''}
 <div class="lead-actions"><a class="button secondary" href="${ref('leads',l.id)}">Редактирай</a>${l.stage==='found'?`<button type="button" class="button secondary" data-action="lead-contact" data-id="${esc(l.id)}">✓ Писах</button>`:''}${!['won','lost'].includes(l.stage)?`<button type="button" class="button primary" data-action="lead-win" data-id="${esc(l.id)}">Спечелен →</button>`:''}${l.stage==='won'&&l.won_client_id?`<a class="button primary" href="${ref('clients',l.won_client_id)}">Клиент →</a>`:''}</div></article>`}).join('')}</div>`:empty('Няма leads по този филтър','Избери друг етап или добави нов контакт.')}
 </section>`;
}
function renderLeadForm(id){
 const l=(db.leads||[]).find(x=>x.id===id)||{};
 const stageOptions=Object.entries(LEAD_STAGES).filter(([key])=>key!=='won'||l.stage==='won');
 const fields=input('name','Име на бизнес / контакт *',l.name,{required:true,max:120,placeholder:'Fit House'})+input('company','Бизнес / организация',l.company,{max:120})+
 input('instagram','Instagram профил',l.instagram,{max:150,placeholder:'@fithouse'})+input('category','Категория',l.category,{max:100,placeholder:'Фитнес, спорт, wellness...'})+
 select('stage','Етап',stageOptions,l.stage||'found')+input('contact_date','Дата на контакт',l.contact_date,{type:'date'})+
 input('followup_date','Следващ контакт',l.followup_date,{type:'date'})+input('source','Източник',l.source,{max:100,placeholder:'Instagram / AI / Препоръка'})+
 input('email','Имейл',l.email,{type:'email',max:180})+input('phone','Телефон',l.phone,{type:'tel',max:70});
 const notes=`<div class="form-section-heading">Разговор и следващи действия</div>${textArea('notes','Бележки, оферта, кога да пишеш отново',l.notes)}${l.stage==='won'&&l.won_client_id?`<a class="button secondary" href="${ref('clients',l.won_client_id)}">Отвори клиента →</a>`:''}`;
 return wrapForm(id?'Редактирай Lead':'Нов Lead','Потенциален клиент',fields,notes,'leads',id,'leads');
}
function renderClients(q=''){const clients=[...db.clients].sort((a,b)=>a.name.localeCompare(b.name,'bg')).filter(c=>(`${c.name} ${c.company} ${c.instagram}`).toLowerCase().includes(q.toLowerCase()));
return `${page('Клиенти','Хората и бизнесите, с които работиш или искаш да работиш.',primary('#/clients/new','Добави клиент'),'КОНТАКТИ И БИЗНЕСИ')}<section class="panel"><div class="toolbar"><label class="search-box"><span>⌕</span><input id="client-search" placeholder="Търси по име, бизнес или Instagram" value="${esc(q)}"></label><span class="results-count">${clients.length} резултата</span></div>${clients.length?`<div class="client-grid">${clients.map(c=>{const p=db.projects.filter(p=>p.client_id===c.id);return `<article class="client-card"><div class="client-card-top"><span class="client-avatar">${esc(c.name.charAt(0).toUpperCase())}</span><a class="icon-button" href="${ref('clients',c.id)}">✎</a></div><h3>${esc(c.name)}</h3><p>${esc(c.company)||'Частно лице'}</p><div class="client-meta">${c.instagram?`<span>${esc(c.instagram)}</span>`:''}${c.phone?`<span>${esc(c.phone)}</span>`:''}</div><div class="client-contact-actions">${c.email?`<a href="mailto:${esc(c.email)}">Имейл ↗</a>`:''}${c.phone?`<a href="tel:${esc(c.phone)}">Позвъни ↗</a>`:''}</div><div class="client-card-bottom"><span>Проекти</span><strong>${p.length}</strong></div><a class="client-action" href="#/projects/new?client_id=${eurl(c.id)}">＋ Нов проект</a></article>`}).join('')}</div>`:empty('Все още нямаш клиенти','Добави първия си контакт или бизнес.')}</section>`;
}
function renderProjects(stage='all'){const list=[...db.projects].filter(p=>stage==='all'||p.stage===stage).sort((a,b)=>b.created_at.localeCompare(a.created_at));
 return `${page('Проекти','От първото запитване до последното плащане.',primary('#/projects/new','Нов проект'),'ЗАПИТВАНИЯ И РАБОТА')}<section class="panel"><div class="project-filters">${[['all','Всички'],...Object.entries(STAGES)].map(([k,v])=>`<a href="#/projects?stage=${eurl(k)}" class="filter-pill ${k===stage?'selected':''}">${v}</a>`).join('')}</div>${list.length?`<div class="project-grid">${list.map(p=>`<article class="project-card"><div class="project-head"><span class="stage-pill ${esc(p.stage)}">${esc(STAGES[p.stage]||p.stage)}</span><span class="project-type">${esc(p.kind)}</span></div><h3>${esc(p.title)}</h3><p>${esc(clientName(p.client_id))}</p><div class="project-value"><span>Стойност</span><strong>${fmt(p.amount_cents)}</strong></div><div class="project-dates"><div><span>Снимки</span><strong>${prettyDate(p.shoot_date)}</strong></div><div><span>Следващ контакт</span><strong class="${p.followup_date&&p.followup_date<now()?'overdue-text':''}">${prettyDate(p.followup_date)}</strong></div></div><div class="project-foot"><span>Остава: ${fmt(pending(p))}</span><a href="${ref('projects',p.id)}">Отвори →</a></div></article>`).join('')}</div>`:empty('Няма проекти в този етап','Добави нов проект или избери друг филтър.')}</section>`;
}
function renderFinance(){
 const tx=transactionsForPeriod(db.transactions,periodMode,periodMonth).sort((a,b)=>b.date.localeCompare(a.date));
 const {income,expense,net}=financialTotals(tx);
 const list=tx.filter(t=>kindFilter==='all'||t.kind===kindFilter);
 const periodLabel=periodMode==='all'?'за всички периоди':`за ${periodMonth.slice(5)}.${periodMonth.slice(0,4)}`;
 return `${page('Финанси','Реални приходи и разходи по дата на плащане.',primary('#/finance/new?kind=income','Приход')+secondary('#/finance/new?kind=expense','Разход'),'ПЪЛЕН КОНТРОЛ ВЪРХУ ПАРИТЕ')}
 ${renderPeriodSelector()}
 <div class="metric-grid finance-metrics">${metric('Получени приходи',income,periodLabel)}${metric('Платени разходи',expense,periodLabel,'↘','danger')}${metric('Финансов резултат',net,'Приходи минус разходи','✦','light',true)}</div>
 ${periodMode==='month'?renderOverallSnapshot():''}
 <section class="panel"><div class="panel-heading finance-heading"><div><h2>Движения</h2><p>Записи ${periodLabel} · ${list.length} ${list.length===1?'запис':'записа'}</p></div><div class="segment">${[['all','Всички'],['income','Приходи'],['expense','Разходи']].map(([k,v])=>`<a href="#/finance?kind=${k}" class="${kindFilter===k?'selected':''}">${v}</a>`).join('')}</div></div>${txList(list)}</section><p class="disclaimer">Управленски отчет на касова основа. Не изчислява ДДС, данъци и осигуровки.</p>`;
}
function input(name,title,val='',opts={}){return `<label class="field ${opts.full?'full-span':''}"><span>${title}</span><input name="${name}" type="${opts.type||'text'}" ${opts.required?'required':''} ${opts.inputmode?`inputmode="${opts.inputmode}"`:''} ${opts.max?`maxlength="${opts.max}"`:''} value="${esc(val)}" placeholder="${esc(opts.placeholder||'')}"></label>`}
function select(name,title,options,val='',full=false){return `<label class="field ${full?'full-span':''}"><span>${title}</span><select name="${name}">${options.map(([v,label])=>`<option value="${esc(v)}" ${String(v)===String(val||'')?'selected':''}>${esc(label)}</option>`).join('')}</select></label>`}
function textArea(name,title,val=''){return `<label class="field"><span>${title}</span><textarea name="${name}" rows="4">${esc(val)}</textarea></label>`}
function wrapForm(title,section,grid,notes='',back='',id='',type=''){return `${page(title,'Попълни само необходимото.')}<form class="panel form-panel" id="record-form" data-type="${type}" data-id="${id}"><div class="form-section-heading">${section}</div><div class="form-grid">${grid}</div>${notes?`<div class="form-divider"></div>${notes}`:''}<div class="form-actions"><a class="button secondary" href="#/${back}">Отказ</a><button class="button primary" type="submit">${id?'Запази промените':'Създай запис'} →</button></div></form>${id?`<div class="danger-form"><button type="button" class="danger-text" data-action="delete" data-type="${type}" data-id="${id}">Изтрий този запис</button></div>`:''}`}
function renderClientForm(id){const c=db.clients.find(c=>c.id===id)||{};
 const fields=input('name','Име / контакт *',c.name,{required:true,max:120,placeholder:'Иван Иванов'})+input('company','Бизнес / организация',c.company,{max:120,placeholder:'Fit House'})+input('instagram','Instagram',c.instagram,{max:150,placeholder:'@profile'})+input('email','Имейл',c.email,{type:'email',max:180})+input('phone','Телефон',c.phone,{type:'tel',max:70});
 return wrapForm(id?'Редакция на клиент':'Нов клиент','Основна информация',fields,`<div class="form-section-heading">Бележки</div>${textArea('notes','Какво е важно да знаеш',c.notes)}`,'clients',id,'clients');
}
function renderProjectForm(id,params){const p=db.projects.find(x=>x.id===id)||{};const copt=[['','— Без клиент —'],...db.clients.map(c=>[c.id,c.name+(c.company?' · '+c.company:'')])];
 const fields=input('title','Име на проекта *',p.title,{required:true,max:180,full:true,placeholder:'3 Reels — декември'})+select('client_id','Клиент',copt,p.client_id||params.get('client_id'))+select('kind','Тип работа',TYPES.map(t=>[t,t]),p.kind||TYPES[0])+select('stage','Етап',Object.entries(STAGES),p.stage||'lead')+input('amount','Договорена сума (EUR)',p.amount_cents!=null?(p.amount_cents/100).toFixed(2):'0.00',{inputmode:'decimal'});
 const notes=`<div class="form-section-heading">Снимки и следващи действия</div><div class="form-grid">${input('shoot_date','Дата на снимки',p.shoot_date,{type:'date'})}${input('followup_date','Следващ контакт',p.followup_date,{type:'date'})}</div>${textArea('notes','Бележки и задачи',p.notes)}`;
 return `${id?`<div class="project-summary"><div><span>Договорено</span><strong>${fmt(p.amount_cents)}</strong></div><div><span>Платено</span><strong>${fmt(paid(p.id))}</strong></div><div><span>Остатък</span><strong>${fmt(pending(p))}</strong></div><a href="#/finance/new?kind=income&project_id=${eurl(id)}" class="button small primary">＋ Плащане</a></div>`:''}${wrapForm(id?'Редактирай проект':'Нов проект','Проект и клиент',fields,notes,'projects',id,'projects')}`;
}
function renderTransactionForm(id,params){const t=db.transactions.find(t=>t.id===id)||{};
 const kind=t.kind||params.get('kind')||'income', copt=[['','— Без клиент —'],...db.clients.map(c=>[c.id,c.name])], popt=[['','— Без проект —'],...db.projects.map(p=>[p.id,p.title])];
 const fields=select('kind','Тип движение',[['income','↙ Приход'],['expense','↗ Разход']],kind)+input('amount','Сума (EUR) *',t.amount_cents!=null?(t.amount_cents/100).toFixed(2):'',{required:true,inputmode:'decimal',placeholder:'150.00'})+input('date','Дата *',t.date||now(),{type:'date',required:true})+select('category','Категория',[...new Set([...INCOME,...EXPENSE,t.category].filter(Boolean))].map(c=>[c,c]),t.category|| (kind==='income'?INCOME[0]:EXPENSE[0]))+select('client_id','Клиент',copt,t.client_id||params.get('client_id'))+select('project_id','Проект',popt,t.project_id||params.get('project_id'))+input('note','Описание',t.note,{max:500,full:true,placeholder:'Капаро / транспорт / монтаж...'});
 return wrapForm(id?'Редактирай движение':'Ново движение','Приход или разход',fields,'','finance',id,'transactions');
}
function renderSettings(){return `${page('Още','Архивирай данните и управлявай достъпа.','','НАСТРОЙКИ И СИГУРНОСТ')}<div class="settings-grid"><section class="panel settings-panel"><span class="settings-badge">↓</span><h2>Пълен архив</h2><p>Изтегли JSON файл с всичките си клиенти, проекти и финанси. Препоръчително веднъж седмично.</p><button class="button primary" data-action="backup">Изтегли архив</button></section><section class="panel settings-panel"><span class="settings-badge teal">↗</span><h2>Финансов експорт</h2><p>Изтегли приходи и разходи във формат CSV за Excel.</p><button class="button secondary" data-action="csv">Изтегли CSV</button></section><section class="panel settings-panel"><span class="settings-badge">⤴</span><h2>Възстановяване</h2><p>Възстанови архив от тази версия. Ще презапише всички текущи записи.</p><label class="button secondary" for="restore-file">Избери архив</label><input id="restore-file" type="file" accept="application/json,.json" hidden></section><section class="panel settings-panel"><span class="settings-badge teal">✓</span><h2>Достъп</h2><p>Приложението е защитено с парола. За смяна на паролата редактирай CRM_PASSWORD в Netlify.</p><button class="button secondary" data-action="logout">Изход</button></section></div><section class="panel settings-about" style="padding:24px"><div><span class="eyebrow">СТАТИСТИКА</span><h2>Studio CRM · Netlify</h2></div><div class="about-numbers"><div><strong>${db.clients.length}</strong><span>Клиенти</span></div><div><strong>${db.projects.length}</strong><span>Проекти</span></div><div><strong>${db.transactions.length}</strong><span>Движения</span></div><div><strong>${(db.leads||[]).length}</strong><span>Leads</span></div></div></section><p class="disclaimer">Съхранение: Netlify Blobs. Данните остават при нов деплой, но прави редовни архиви. Не е счетоводен софтуер.</p>`}
function parseLocation(){const hash=decodeURIComponent(location.hash.slice(1)||'/');const [path,query='']=hash.split('?');return {parts:path.split('/').filter(Boolean),params:new URLSearchParams(query)} }
function render(){if(!db)return;db.leads??=[];const {parts,params}=parseLocation(), section=parts[0]||'dashboard';const active=section==='dashboard'?'dashboard':section; if(section==='finance' && params.has('kind') && parts.length===1) kindFilter=['all','income','expense'].includes(params.get('kind'))?params.get('kind'):'all';
 for(const el of ['#side-nav','#bottom-nav']){$(el).innerHTML=(el==='#bottom-nav'?NAV.filter(([k])=>k!=='ai-leads'):NAV).map(([k,u,label,ico])=>`<a href="${u}" class="${el==='#side-nav'?'nav-link':'bottom-link'} ${active===k?'active':''}"><span class="icon"><img src="/icons/${ico}.svg" alt="" aria-hidden="true"></span>${el==='#side-nav'?label:`<span>${label}</span>`}${el==='#side-nav'&&active===k?'<span class="nav-dot"></span>':''}</a>`).join('')}
 const show=section==='dashboard'?renderDashboard():section==='leads'?(parts[1]==='new'||parts[2]==='edit'?renderLeadForm(parts[1]==='new'?'':parts[1]):renderLeads()):section==='clients'?(parts[1]==='new'||parts[2]==='edit'?renderClientForm(parts[1]==='new'?'':parts[1]):renderClients(filter)):section==='projects'?(parts[1]==='new'||parts[2]==='edit'?renderProjectForm(parts[1]==='new'?'':parts[1],params):renderProjects(params.get('stage')||'all')):section==='finance'?(parts[1]==='new'||parts[2]==='edit'?renderTransactionForm(parts[1]==='new'?'':parts[1],params):renderFinance()):renderSettings();
 $('#view').innerHTML=(alertText?`<div class="${alertText.startsWith('✓')?'toast':'alert'}" role="status">${esc(alertText)}</div>`:'')+show;
 if(section!=='clients' || parts.length>1)filter='';
}
async function api(url,options={}){const r=await fetch(url,{credentials:'same-origin',cache:'no-store',...options});const data=await r.json().catch(()=>({error:'Сървърът не отговори с JSON.'}));if(!r.ok)throw Object.assign(new Error(data.error||'Грешка при заявката'),{status:r.status});return data}
async function initialLoad(){try{const auth=await api('/api/auth');if(!auth.authenticated){showLogin();return}db=await api('/api/data');showApp()}catch(e){showLogin(e.message)}}
function showLogin(error=''){$('#app').hidden=true;$('#login').hidden=false;if(error){$('#login-error').textContent=error;$('#login-error').hidden=false}}
function showApp(){db.leads??=[];$('#app').hidden=false;$('#login').hidden=true;$('#today-pill').textContent=prettyDate(now());render()}
function routeTo(url){location.hash=url;render();window.scrollTo(0,0)}
function value(form,key){return String(form.elements[key]?.value||'').trim()}
function parseMoney(v){const s=String(v).replace(',','.').trim();if(!/^\d{1,9}(\.\d{1,2})?$/.test(s))throw new Error('Въведи валидна сума (например 125.50).');const [a,b='']=s.split('.');return Number(a)*100+Number((b+'00').slice(0,2))}
async function mutateData(payload){if(busy)return;busy=true;try{db=await api('/api/data',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({revision:db.revision,...payload})});alertText='✓ Промените са запазени.';return true}catch(e){alertText=e.message;if(e.status===409){db=await api('/api/data').catch(()=>db)}render();return false}finally{busy=false}}
function fileDownload(content,name,type){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function downloadCsv(){const rows=[['Дата','Тип','Категория','Описание','Клиент','Проект','EUR'],...db.transactions.map(t=>[t.date,t.kind==='income'?'Приход':'Разход',t.category,t.note,clientName(t.client_id),projectName(t.project_id),(t.amount_cents/100).toFixed(2)])];const csv='\ufeff'+rows.map(r=>r.map(c=>{let text=String(c??'');if(/^[\t\r\n =+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"'}).join(';')).join('\r\n');fileDownload(csv,`studio-crm-finance-${now()}.csv`,'text/csv;charset=utf-8')}
async function logout(){await api('/api/auth',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'logout'})}).catch(()=>{});db=null;location.hash='#/';showLogin();$('#login-password').value=''}
$('#login-form').addEventListener('submit',async ev=>{ev.preventDefault();$('#login-error').hidden=true;const btn=ev.target.querySelector('button');btn.disabled=true;try{await api('/api/auth',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'login',password:$('#login-password').value})});db=await api('/api/data');showApp()}catch(e){showLogin(e.message)}finally{btn.disabled=false}});
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0)});
document.addEventListener('click',async ev=>{const btn=ev.target.closest('[data-action]');if(!btn||!db)return;ev.preventDefault();const action=btn.dataset.action;
 if(action==='logout'){await logout();return}if(action==='backup'){fileDownload(JSON.stringify(db,null,2),`studio-crm-backup-${now()}.json`,'application/json');return}if(action==='csv'){downloadCsv();return}
 if(action==='lead-contact'){
   const lead=db.leads.find(l=>l.id===btn.dataset.id);if(!lead||lead.stage!=='found')return;
   if(await mutateData({action:'update',type:'leads',id:lead.id,payload:{...lead,stage:'contacted',contact_date:now(),followup_date:lead.followup_date||futureDate(4)}}))render();return;
 }
 if(action==='lead-win'){
   const lead=db.leads.find(l=>l.id===btn.dataset.id);if(!lead||['won','lost'].includes(lead.stage))return;
   if(!confirm('Да преместя „'+lead.name+'“ в Клиенти като спечелена сделка?'))return;
   if(await mutateData({action:'promote',type:'leads',id:lead.id}))render();return;
 }
 if(action==='delete'){const type=btn.dataset.type;const conf=type==='leads'?'Да изтрия този потенциален клиент?':type==='clients'?'Да изтрия този клиент?':type==='projects'?'Да изтрия проекта? Свързаните плащания ще останат.':'Да изтрия този финансов запис?';if(!confirm(conf))return;
 if(await mutateData({action:'delete',type,id:btn.dataset.id}))routeTo('#/'+(type==='transactions'?'finance':type));}
});
document.addEventListener('submit',async ev=>{if(ev.target.id!=='record-form')return;ev.preventDefault();const form=ev.target,type=form.dataset.type,id=form.dataset.id;const button=form.querySelector('button[type="submit"]');button.disabled=true;
 try{let payload;if(type==='clients')payload={name:value(form,'name'),company:value(form,'company'),instagram:value(form,'instagram'),email:value(form,'email'),phone:value(form,'phone'),notes:value(form,'notes')};
 else if(type==='leads')payload={name:value(form,'name'),company:value(form,'company'),instagram:value(form,'instagram'),category:value(form,'category'),stage:value(form,'stage'),contact_date:value(form,'contact_date'),followup_date:value(form,'followup_date'),source:value(form,'source'),email:value(form,'email'),phone:value(form,'phone'),notes:value(form,'notes'),ai_lead_id:id?db.leads.find(l=>l.id===id)?.ai_lead_id||'':''};
 else if(type==='projects')payload={title:value(form,'title'),client_id:value(form,'client_id')||null,kind:value(form,'kind'),stage:value(form,'stage'),amount_cents:parseMoney(value(form,'amount')||'0'),shoot_date:value(form,'shoot_date'),followup_date:value(form,'followup_date'),notes:value(form,'notes')};
 else payload={kind:value(form,'kind'),amount_cents:parseMoney(value(form,'amount')),date:value(form,'date'),category:value(form,'category'),client_id:value(form,'client_id')||null,project_id:value(form,'project_id')||null,note:value(form,'note')};
 if(await mutateData({type,action:id?'update':'create',id,payload}))routeTo('#/'+(type==='transactions'?'finance':type));
 }catch(e){alertText=e.message;render()}finally{button.disabled=false}
});
document.addEventListener('input',ev=>{if(ev.target.id==='lead-search'){leadSearch=ev.target.value;const pos=ev.target.selectionStart;$('#view').innerHTML=renderLeads();const el=$('#lead-search');el.focus();el.setSelectionRange(pos,pos);return;}
 if(ev.target.id==='client-search'){filter=ev.target.value;const pos=ev.target.selectionStart;const last=filter;$('#view').innerHTML=renderClients(last);const el=$('#client-search');el.focus();el.setSelectionRange(pos,pos)}});
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-lead-filter]');if(!b||!db)return;leadStageFilter=b.dataset.leadFilter;render();});
document.addEventListener('click',ev=>{const btn=ev.target.closest('[data-period]');if(!btn||!db)return;const option=btn.dataset.period;if(option==='all'||option==='month')periodMode=option;else if(option==='current'){periodMode='month';periodMonth=currentMonth();}render();});
document.addEventListener('change',async ev=>{if(ev.target.id==='period-month'){if(/^\\d{4}-(0[1-9]|1[0-2])$/.test(ev.target.value)){periodMonth=ev.target.value;periodMode='month';}render();}
 if(ev.target.id==='restore-file'&&ev.target.files.length){const f=ev.target.files[0];if(f.size>2500000){alert('Файлът е прекалено голям.');return}if(!confirm('Това ще ПРЕЗАПИШЕ всички клиенти, проекти, плащания и leads с данните от архива. Старите архиви не съдържат leads. Продължаваш ли?'))return;
 try{const data=JSON.parse(await f.text());if(await mutateData({action:'restore',backup:data}))render()}catch(e){alertText='Невалиден архив: '+e.message;render()}}
});
initialLoad();
