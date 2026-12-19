import test from 'node:test';
import assert from 'node:assert/strict';
import {changeRegistration,advanceRegistrationClock,allowance,blockers,orderedClaims,regOf,participantRegistration,organizerRegistration,eventRegistration} from '../server/registration.js';
const clock='2030-06-01T10:00';
const p=(id,division='A')=>({id,name:'Student '+id,email:id+'@local.test',role:'participant',division});
const owner={id:'owner',role:'organizer'},other={id:'other',role:'organizer'};
const event=(code,capacity=1,format='Workshop',closing='2030-06-02T10:00')=>({code,capacity,format,closing,opening:'2030-06-01T09:00',published:true,ownerId:'owner'});
const fixture=(events)=>({clock,events});
const act=(d,u,a,b={},target)=>changeRegistration(d,u,a,b,target);
const enter=(d,u,code,teamId)=>act(d,u,'enter',{eventCode:code,teamId});
const last=d=>regOf(d).entries.at(-1);
const withdraw=(d,u,id,reason)=>act(d,u,'withdraw',{entryId:id,reason});
function reject(d,fn,pattern){const before=structuredClone(d);assert.throws(fn,pattern);assert.deepEqual(d,before);}
function form(d,u,code,name='Team'){return act(d,u,'form',{eventCode:code,name});}
function invite(d,u,teamId,target){return act(d,u,'invite',{teamId,email:target.email},target);}
const newestInvite=d=>regOf(d).invitations.at(-1).id;
const teamId=d=>regOf(d).teams.at(-1).id;
test('workshop capacity, individual history, duplicates, persistent notice read and auth',()=>{
 const a=p('a'),b=p('b'),x=p('x');let d=fixture([event('W')]);
 d=enter(d,a,'W');const id=last(d).id;assert.equal(last(d).status,'Confirmed');assert.equal(last(d).confirmedAt,clock);
 reject(d,()=>enter(d,a,'W'),/active/);
 d=enter(d,b,'W');assert.equal(last(d).status,'Waiting');assert.equal(allowance(regOf(d),b.id),0);
 assert.deepEqual(eventRegistration(d,d.events[0],b).myStatus,'Waiting');
 reject(d,()=>withdraw(d,x,id),/Only/);reject(d,()=>withdraw(d,other,id,'reason'),/Only/);
 reject(d,()=>withdraw(d,owner,id,''),/reason/);
 d=withdraw(d,owner,id,'No longer available');assert.equal(regOf(d).entries[0].withdrawalReason,'No longer available');
 assert.equal(last(d).status,'Confirmed');assert.equal(last(d).submittedAt,clock);
 const unchanged=withdraw(d,owner,id,'Again');assert.equal(unchanged,d);
 const n=participantRegistration(d,b).notices[0];assert.equal(n.action,'Promoted to confirmed');
 reject(d,()=>act(d,a,'read',{noticeId:n.id}),/not found/);
 d=act(d,b,'read',{noticeId:n.id});assert.equal(participantRegistration(d,b).unread,1);
 assert.equal(act(d,b,'read',{noticeId:n.id}),d);
 assert.equal(organizerRegistration(d,d.events[0],owner).occupancy,1);
 reject(d,()=>organizerRegistration(d,d.events[0],other),/own events/);
});
test('division B > A > C, equal-minute FIFO, original IDs preserved and fresh entry loses priority',()=>{
 const holder=p('h'),c=p('c','C'),a=p('a','A'),b1=p('b1','B'),b2=p('b2','B');let d=fixture([event('W')]);
 for(const u of [holder,c,a,b1,b2])d=enter(d,u,'W');
 assert.deepEqual(orderedClaims(regOf(d),'W').map(e=>e.roster[0].id),['b1','b2','a','c']);
 const old=regOf(d).entries.find(e=>e.roster[0].id==='b1');
 d=withdraw(d,b1,old.id);d=enter(d,b1,'W');assert.notEqual(last(d).id,old.id);
 assert.deepEqual(orderedClaims(regOf(d),'W').map(e=>e.roster[0].id),['b2','b1','a','c']);
 const winner=regOf(d).entries.find(e=>e.roster[0].id==='b2');
 d=withdraw(d,holder,regOf(d).entries[0].id);
 const promoted=regOf(d).entries.find(e=>e.id===winner.id);assert.equal(promoted.status,'Confirmed');assert.equal(promoted.submittedAt,winner.submittedAt);
});
test('allowance counts closed confirmations; full event can queue at limit; vacant event declines',()=>{
 const a=p('a'),h=p('h');let d=fixture([...Array.from({length:5},(_,i)=>event('W'+i,2,'Workshop','2030-06-01T11:00')),event('FULL'),event('FREE')]);
 for(let i=0;i<5;i++)d=enter(d,a,'W'+i);
 d=enter(d,h,'FULL');d=enter(d,a,'FULL');assert.equal(last(d).status,'Waiting');assert.equal(blockers(regOf(d),last(d))[0].id,'a');
 reject(d,()=>enter(d,a,'FREE'),/five confirmed/);
 d=advanceRegistrationClock(d,'2030-06-01T11:30');assert.equal(allowance(regOf(d),'a'),5);
 d=withdraw(d,h,regOf(d).entries.find(e=>e.eventCode==='FULL'&&e.status==='Confirmed').id);
 assert.equal(last(d).status,'Waiting');assert.equal(eventRegistration(d,d.events[5],a).vacancies,1);
 const eligible=p('eligible');d=enter(d,eligible,'FULL');assert.equal(last(d).status,'Confirmed');
});
test('global settlement honors smaller event capacity then ascending text code, skipping blocked claims',()=>{
 const a=p('a','B'),b=p('b','A'),h=p('h'),j=p('j'),k=p('k');let d=fixture([...Array.from({length:5},(_,i)=>event('BASE'+i)),event('C2',1),event('C10',1),event('LARGE',2)]);
 for(let i=0;i<5;i++)d=enter(d,a,'BASE'+i);
 d=enter(d,h,'C2');d=enter(d,j,'C10');d=enter(d,k,'LARGE');d=enter(d,h,'LARGE');
 d=enter(d,a,'C2');d=enter(d,a,'C10');d=enter(d,a,'LARGE');d=enter(d,b,'C2');
 for(const [u,code] of [[j,'C10'],[h,'LARGE'],[h,'C2']]){
   d=withdraw(d,u,regOf(d).entries.find(e=>e.eventCode===code&&e.status==='Confirmed'&&e.roster[0].id===u.id).id);
 }
 assert.equal(regOf(d).entries.find(e=>e.eventCode==='C2'&&e.roster[0].id==='b').status,'Confirmed');
 // Both C10 and LARGE now have blocked A's claim and a vacancy.
 d=withdraw(d,a,regOf(d).entries[0].id);
 assert.equal(regOf(d).entries.find(e=>e.eventCode==='C10'&&e.roster[0].id==='a').status,'Confirmed');
 assert.equal(regOf(d).entries.find(e=>e.eventCode==='LARGE'&&e.roster[0].id==='a').status,'Waiting');
});
test('team invitations, division from captain, captain-only submission, roster lock and immutable history',()=>{
 const a=p('a','B'),b=p('b','A'),c=p('c','C'),x=p('x');let d=fixture([event('C',1,'Competition'),event('C2',1,'Competition')]);
 d=form(d,a,'C','Alpha');const t=teamId(d);d=form(d,x,'C','Other');const otherTeam=teamId(d);
 reject(d,()=>form(d,a,'C'),/already/);d=form(d,a,'C2');assert.equal(regOf(d).teams.length,3);
 d=invite(d,a,t,b);const i1=newestInvite(d);reject(d,()=>invite(d,a,t,b),/outstanding/);
 d=invite(d,x,otherTeam,b);const i2=newestInvite(d);
 reject(d,()=>act(d,c,'accept',{invitationId:i1}),/recipient/);
 d=act(d,b,'accept',{invitationId:i1});assert.equal(regOf(d).invitations.find(i=>i.id===i2).status,'Expired');
 reject(d,()=>enter(d,b,'C',t),/captain/);d=invite(d,a,t,c);const i3=newestInvite(d);
 d=enter(d,a,'C',t);const en=last(d);assert.equal(en.division,'B');assert.equal(en.roster.length,2);assert.equal(en.captainId,'a');
 assert.equal(regOf(d).invitations.find(i=>i.id===i3).status,'Expired');assert.equal(allowance(regOf(d),'b'),1);
 reject(d,()=>act(d,a,'transfer',{teamId:t,memberId:b.id}),/locked/);
 reject(d,()=>act(d,b,'leave',{teamId:t}),/locked/);
 reject(d,()=>withdraw(d,b,en.id),/Only/);
 d=withdraw(d,a,en.id);
 d=act(d,a,'transfer',{teamId:t,memberId:b.id});d=act(d,a,'leave',{teamId:t});
 assert.equal(regOf(d).entries.find(e=>e.id===en.id).captainId,'a');assert.equal(regOf(d).entries.find(e=>e.id===en.id).roster.length,2);
 assert.equal(regOf(d).teams.find(t1=>t1.id===t).captainId,'b');
});
test('team roster maximum four, declines and revocations persist, captain cannot leave without transfer',()=>{
 const a=p('a'),b=p('b'),c=p('c'),e=p('e'),f=p('f'),g=p('g');let d=fixture([event('C',1,'Competition')]);
 d=form(d,a,'C');const t=teamId(d);
 reject(d,()=>enter(d,a,'C',t),/2 to 4/);reject(d,()=>act(d,a,'leave',{teamId:t}),/Transfer/);
 d=invite(d,a,t,b);const i=newestInvite(d);d=act(d,b,'decline',{invitationId:i});
 d=invite(d,a,t,b);const j=newestInvite(d);d=act(d,a,'revoke',{invitationId:j});
 for(const m of [b,c,e,f])d=invite(d,a,t,m);
 for(const m of [b,c,e])d=act(d,m,'accept',{invitationId:regOf(d).invitations.find(x=>x.recipient.id===m.id&&x.status==='Pending').id});
 reject(d,()=>act(d,f,'accept',{invitationId:newestInvite(d)}),/four/);
 reject(d,()=>invite(d,a,t,g),/four/);
 assert.equal(regOf(d).teams[0].roster.length,4);
 assert.deepEqual(participantRegistration(d,b).invitations.map(i=>i.status),['Accepted','Revoked','Declined']);
});
test('team allowance checks every member; team waiting lock and closing expiration with exact times',()=>{
 const a=p('a'),b=p('b'),h=p('h'),j=p('j'),x=p('x');
 let d=fixture([...Array.from({length:5},(_,i)=>event('W'+i)),event('C',1,'Competition','2030-06-01T11:00'),event('D',1,'Competition','2030-06-01T12:00')]);
 for(let i=0;i<5;i++)d=enter(d,b,'W'+i);
 d=form(d,a,'C');const t=teamId(d);d=invite(d,a,t,b);d=act(d,b,'accept',{invitationId:newestInvite(d)});
 reject(d,()=>enter(d,a,'C',t),/five confirmed/);
 d=form(d,h,'C');const u=teamId(d);d=invite(d,h,u,j);d=act(d,j,'accept',{invitationId:newestInvite(d)});d=enter(d,h,'C',u);
 d=enter(d,a,'C',t);const waiting=last(d);assert.deepEqual(blockers(regOf(d),waiting).map(m=>m.id),['b']);
 d=form(d,a,'D');const v=teamId(d);d=invite(d,a,v,x);const inv=newestInvite(d);
 d=advanceRegistrationClock(d,'2030-06-01T13:00');
 assert.equal(regOf(d).entries.find(e=>e.id===waiting.id).status,'Expired');
 assert.equal(regOf(d).entries.find(e=>e.id===waiting.id).updatedAt,'2030-06-01T11:00');
 assert.equal(regOf(d).invitations.find(i=>i.id===inv).outcomeTime,'2030-06-01T12:00');
 assert.equal(participantRegistration(d,a).teams.find(e=>e.id===t).locked,false);
 assert.equal(allowance(regOf(d),'h'),1);assert.equal(allowance(regOf(d),'b'),5);
 reject(d,()=>act(d,a,'invite',{teamId:v},x),/not open/);
});
test('equal-capacity cross-event precedence compares code as text, not a number',()=>{
 const a=p('a'),h=p('h'),j=p('j');let d=fixture([...Array.from({length:5},(_,i)=>event('BASE'+i)),event('W2'),event('W10')]);
 for(let i=0;i<5;i++)d=enter(d,a,'BASE'+i);
 d=enter(d,h,'W2');d=enter(d,j,'W10');d=enter(d,a,'W2');d=enter(d,a,'W10');
 d=withdraw(d,h,regOf(d).entries.find(e=>e.eventCode==='W2'&&e.status==='Confirmed').id);
 d=withdraw(d,j,regOf(d).entries.find(e=>e.eventCode==='W10'&&e.status==='Confirmed').id);
 d=withdraw(d,a,regOf(d).entries[0].id);
 assert.equal(regOf(d).entries.find(e=>e.eventCode==='W10'&&e.roster[0].id==='a').status,'Confirmed');
 assert.equal(regOf(d).entries.find(e=>e.eventCode==='W2'&&e.roster[0].id==='a').status,'Waiting');
});
