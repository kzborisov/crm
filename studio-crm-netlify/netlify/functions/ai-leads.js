import {envReady,hasSession,safeRequest,json} from '../lib/security.js';
import {read,change,initialLeads,settings,store,keys,importBatch} from '../lib/lead-agent.js';
import {enqueue} from '../lib/lead-queue.js';
import {initial,mutate} from '../lib/model.js';
export default async function(request){if(!envReady()||!hasSession(request))return json({error:'Влез с парола.'},401);if(request.method==='GET')return json({...((await read())?.data||initialLeads()),configured:!!process.env.OPENAI_API_KEY});if(request.method!=='POST'||!safeRequest(request))return json({error:'Невалидна заявка.'},403);try{const raw=await request.text();if(new TextEncoder().encode(raw).length>1000000)return json({error:'Файлът е над 1 MB.'},413);const body=JSON.parse(raw);if(body.action==='import'){const db=await store().get('data-v1',{type:'json',consistency:'strong'});let summary;await change(s=>{const batch=importBatch(body.payload,[...s.leads,...(db?.clients||[]),...(db?.leads||[])],s.settings);s.leads.push(...batch.accepted);summary={added:batch.accepted.length,skipped:batch.skipped,total:batch.total};return s;});return json(summary);} if(body.action==='track'){
  const source=(await read())?.data.leads.find(x=>x.id===body.id);
  if(!source || source.status==='rejected')return json({error:'Потенциалният клиент не е намерен.'},404);
  const st=store();let crmId='',already=false;
  for(let i=0;i<8;i++){
    const old=await st.getWithMetadata('data-v1',{type:'json',consistency:'strong'});
    const db=old?.data||initial();
    const existing=(db.leads||[]).find(x=>x.ai_lead_id===source.id);
    if(existing){crmId=existing.id;already=true;break;}
    const next=mutate(db,{type:'leads',action:'create',payload:{
      name:source.name,company:source.name,instagram:source.instagram,email:source.email,phone:source.phone,
      category:source.industry,source:'AI leads',stage:source.status==='contacted'?'contacted':'found',contact_date:'',followup_date:'',
      ai_lead_id:source.id,notes:[source.location,source.website,source.analysis,source.concept,source.outreach,...source.sources].filter(Boolean).join(String.fromCharCode(10))
    }});
    const result=await st.setJSON('data-v1',next,old?{onlyIfMatch:old.etag}:{onlyIfNew:true});
    if(result.modified){crmId=next.leads.at(-1).id;break;}
  }
  if(!crmId)throw new Error('Конфликт при запис. Опитай отново.');
  await change(state=>{const x=state.leads.find(v=>v.id===source.id);if(x){
    x.crm_lead_id=crmId;if(x.status==='new')x.status='approved';
  }return state;});
  return json({ok:true,id:crmId,already});
} if(body.action==='generate')return json(await enqueue());if(body.action==='settings')return json(await change(s=>{s.settings=settings(body.settings);return s;}));if(!['approve','reject','contacted'].includes(body.action))return json({error:'Невалидно действие.'},400);const lead=(await read())?.data.leads.find(x=>x.id===body.id);if(!lead)return json({error:'Липсва запис.'},404);if(body.action==='approve'){if(lead.status!=='new')return json({error:'Записът вече е обработен.'},409);const st=store();let saved=false;for(let i=0;i<8;i++){const old=await st.getWithMetadata('data-v1',{type:'json',consistency:'strong'});const db=old?.data||initial();const k=keys(lead);if(db.clients.some(c=>keys(c).some(v=>k.includes(v)))){saved=true;break;}const next=mutate(db,{type:'clients',action:'create',payload:{name:lead.name,company:lead.name,instagram:lead.instagram,email:lead.email,phone:lead.phone,notes:[lead.website,lead.analysis,lead.concept,lead.outreach,...lead.sources].join('\n')}});const r=await st.setJSON('data-v1',next,old?{onlyIfMatch:old.etag}:{onlyIfNew:true});if(r.modified){saved=true;break;}}if(!saved)throw new Error('Конфликт при запис. Опитай отново.');}return json(await change(s=>{const x=s.leads.find(x=>x.id===body.id);if(x){if(body.action==='approve'&&x.status==='new')x.status='approved';if(body.action==='reject'&&x.status==='new')x.status='rejected';if(body.action==='contacted'&&x.status==='approved')x.status='contacted';}return s;}));}catch(e){return json({error:String(e.message).slice(0,250)},400);}}
