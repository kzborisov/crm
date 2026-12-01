import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,mutate,validateRestore,ValidationError} from '../netlify/lib/model.js';

const make=(db,type,payload)=>mutate(db,{type,action:'create',payload});
const biz={name:'Momentum Climbing',company:'Momentum Climbing',instagram:'@momentumclimbing',
 category:'Спорт',stage:'contacted',contact_date:'2026-12-01',followup_date:'2026-12-05',
 source:'Instagram',notes:'Първи DM'};

test('Sales lead creation preserves clients, projects and paid transactions',()=>{
 let db=make(initial(),'clients',{name:'Existing',company:'Existing Business'});
 const id=db.clients[0].id;
 db=make(db,'projects',{title:'Existing video',client_id:id,kind:'Reels пакет',stage:'confirmed',amount_cents:39000});
 db=make(db,'transactions',{kind:'income',amount_cents:39000,date:'2026-12-01',client_id:id,project_id:db.projects[0].id,category:'Видео'});
 const snapshot=structuredClone({clients:db.clients,projects:db.projects,transactions:db.transactions});
 db=make(db,'leads',biz);
 assert.equal(db.leads.length,1);
 assert.equal(db.leads[0].followup_date,'2026-12-05');
 assert.deepEqual({clients:db.clients,projects:db.projects,transactions:db.transactions},snapshot);
});
test('Duplicate Instagram handles are blocked',()=>{
 const db=make(initial(),'leads',biz);
 assert.throws(()=>make(db,'leads',{...biz,name:'Different',company:'Different',instagram:'https://www.instagram.com/momentumclimbing/'}),ValidationError);
});
test('Promotion creates one client, keeps lead history, clears due date',()=>{
 const db=make(initial(),'leads',biz),id=db.leads[0].id;
 const won=mutate(db,{type:'leads',action:'promote',id});
 assert.equal(won.leads[0].stage,'won');
 assert.equal(won.leads[0].followup_date,'');
 assert.equal(won.clients.length,1);
 assert.equal(won.leads[0].won_client_id,won.clients[0].id);
 assert.equal(db.clients.length,0);
 const twice=mutate(won,{type:'leads',action:'promote',id});
 assert.equal(twice.clients.length,1);
});
test('Promotion reuses an existing business instead of duplicating',()=>{
 let db=make(initial(),'clients',{name:'Current',company:'Momentum Climbing',instagram:'@momentumclimbing'});
 const clientId=db.clients[0].id;
 db=make(db,'leads',{...biz,instagram:''});
 db=mutate(db,{type:'leads',action:'promote',id:db.leads[0].id});
 assert.equal(db.clients.length,1);
 assert.equal(db.leads[0].won_client_id,clientId);
});
test('Legacy backups without leads still restore',()=>{
 const legacy={version:1,revision:4,clients:[],projects:[],transactions:[]};
 const db=validateRestore(legacy);
 assert.deepEqual(db.leads,[]);
 assert.equal(db.revision,5);
});
test('Leads and won relationships survive full backup round-trip',()=>{
 let db=make(initial(),'leads',biz);
 db=mutate(db,{type:'leads',action:'promote',id:db.leads[0].id});
 const restored=validateRestore(JSON.parse(JSON.stringify(db)));
 assert.equal(restored.leads[0].won_client_id,restored.clients[0].id);
 assert.equal(restored.leads[0].stage,'won');
});
test('Existing pre-upgrade data accepts new leads without deleting records',()=>{
 const db={version:1,revision:1,clients:[{id:'00000000-0000-4000-8000-000000000001',name:'Old',company:'',instagram:'',email:'',phone:'',notes:''}],projects:[],transactions:[]};
 const result=make(db,'leads',biz);
 assert.equal(result.clients.length,1);
 assert.equal(result.clients[0].name,'Old');
 assert.equal(result.leads.length,1);
});
