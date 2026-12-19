// Task 2: deterministic pure transitions. All changes (including notices) are committed
// together with the festival version in db.js, so conflicting requests retry safely.
import {need,nonblank,state,advanceClock} from './rules.js';
const ACTIVE = new Set(['Confirmed','Waiting']);
const rank = {B:0,A:1,C:2};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
export const emptyRegistration=()=>({sequence:0,teams:[],invitations:[],entries:[],notices:[]});
export const regOf=d=>d.registration||emptyRegistration();
const copy=d=>structuredClone(regOf(d));
const identity=u=>({id:String(u.id),name:u.name,email:u.email,division:u.division});
const nextId=(r,prefix)=>prefix+'-'+(++r.sequence);
const active=e=>ACTIVE.has(e.status);
const includes=(e,id)=>e.roster.some(m=>m.id===id);
export const allowance=(r,id)=>r.entries.filter(e=>e.status==='Confirmed'&&includes(e,id)).length;
export const blockers=(r,e)=>e.roster.filter(m=>allowance(r,m.id)>=5);
export const orderedClaims=(r,code)=>r.entries.filter(e=>e.eventCode===code&&e.status==='Waiting').sort((a,b)=>rank[a.division]-rank[b.division]||a.sequence-b.sequence);
const confirmed=(r,code)=>r.entries.filter(e=>e.eventCode===code&&e.status==='Confirmed').length;
export const stats=(r,e)=>({capacity:e.capacity,occupancy:confirmed(r,e.code),vacancies:e.capacity-confirmed(r,e.code),queueSize:orderedClaims(r,e.code).length});
const teamFor=(r,code,id)=>r.teams.find(t=>t.eventCode===code&&t.roster.some(m=>m.id===id));
const activeFor=(r,code,id)=>r.entries.find(e=>e.eventCode===code&&active(e)&&includes(e,id));
const teamOf=(r,id)=>r.teams.find(t=>t.id===id);
const captain=t=>t.roster.find(m=>m.id===t.captainId);
const lockFor=(r,t)=>r.entries.find(e=>e.teamId===t.id&&active(e));
const publicTeam=(r,t)=>({...t,captain:captain(t),registrationStatus:lockFor(r,t)?.status||'Not entered',locked:!!lockFor(r,t),invitations:r.invitations.filter(i=>i.teamId===t.id&&i.status==='Pending')});
function eventOpen(d,code,format){const e=d.events.find(e=>e.code===code);need(e&&e.published,'Published event not found.',404);need(state(e,d.clock)==='Open','Registration is not open.');if(format)need(e.format===format,'This action requires a '+format.toLowerCase()+'.');return e;}
function editable(d,r,id){const t=teamOf(r,id);need(t,'Team not found.',404);eventOpen(d,t.eventCode,'Competition');need(!lockFor(r,t),'The team roster and captaincy are locked by an active entry.',409);return t;}
function notify(r,recipients,time,action,details){
  for(const recipientId of new Set(recipients))r.notices.push({id:nextId(r,'N'),recipientId,time,action,read:false,...details});
}
function inviteOutcome(r,i,status,time){
  if(i.status!=='Pending')return;
  i.status=status;i.outcomeTime=time;
  const detail={eventCode:i.eventCode,teamId:i.teamId,teamName:i.teamName,invitationId:i.id};
  // Invitation and revocation are recipient-facing; acceptance/refusal captain-facing.
  const recipients=status==='Revoked'?[i.recipient.id]:['Accepted','Declined'].includes(status)?[i.sender.id]:[i.sender.id,i.recipient.id];
  // Current captain may differ from the original sender after a leadership transfer.
  if(['Accepted','Declined'].includes(status)){
    const t=teamOf(r,i.teamId);if(t)recipients[0]=t.captainId;
  }
  notify(r,recipients,time,'Invitation '+status.toLowerCase(),detail);
}
function expireOther(r,code,id,time,except){for(const i of r.invitations)if(i.eventCode===code&&i.recipient.id===id&&i.id!==except)inviteOutcome(r,i,'Expired',time);}
function expireTeam(r,teamId,time){for(const i of r.invitations)if(i.teamId===teamId)inviteOutcome(r,i,'Expired',time);}
function entryNotice(r,e,time,action,reason){notify(r,e.roster.map(m=>m.id),time,action,{eventCode:e.eventCode,entryId:e.id,teamId:e.teamId,teamName:e.teamName,...(reason?{reason}:{})});}
// Greedy global settlement: restart event precedence after each promotion because the
// promoted roster's allowance can block claims in every other event.
export function settle(d,r,time=d.clock){
  const events=d.events.filter(e=>state(e,time)==='Open').sort((a,b)=>a.capacity-b.capacity||cmp(a.code,b.code));
  for(;;){
    let chosen;
    for(const e of events){
      if(stats(r,e).vacancies<=0)continue;
      chosen=orderedClaims(r,e.code).find(c=>!blockers(r,c).length);
      if(chosen)break;
    }
    if(!chosen)break;
    chosen.status='Confirmed';chosen.confirmedAt=time;chosen.updatedAt=time;
    entryNotice(r,chosen,time,'Promoted to confirmed');
  }
}
export function changeRegistration(d,actor,action,body={},target){
  const r=copy(d),id=actor.id,now=d.clock;
  const participant=()=>need(actor.role==='participant','Participants only.',403);
  const isCaptain=t=>need(t.captainId===id,'Only the current captain may do this.',403);
  if(action==='form'){
    participant();eventOpen(d,body.eventCode,'Competition');
    need(!teamFor(r,body.eventCode,id),'You are already a member of a team in this competition.',409);
    const name=nonblank(body.name,'Team name',100);
    const t={id:nextId(r,'T'),eventCode:body.eventCode,name,captainId:id,roster:[identity(actor)],createdAt:now};
    r.teams.push(t);expireOther(r,t.eventCode,id,now);
  }else if(action==='invite'){
    participant();const t=editable(d,r,body.teamId);isCaptain(t);
    need(target&&target.role==='participant','Registered participant not found.',404);
    need(t.roster.length<4,'The team already has four accepted members.');
    need(!teamFor(r,t.eventCode,target.id),'This participant already belongs to a team in this competition.',409);
    need(!r.invitations.some(i=>i.teamId===t.id&&i.recipient.id===target.id&&i.status==='Pending'),'An outstanding invitation already exists.',409);
    const i={id:nextId(r,'I'),teamId:t.id,teamName:t.name,eventCode:t.eventCode,sender:identity(actor),recipient:identity(target),time:now,status:'Pending',outcomeTime:null};
    r.invitations.push(i);notify(r,[target.id],now,'Invitation received',{eventCode:t.eventCode,teamId:t.id,teamName:t.name,invitationId:i.id});
  }else if(['accept','decline','revoke'].includes(action)){
    participant();const i=r.invitations.find(i=>i.id===body.invitationId);need(i,'Invitation not found.',404);
    const t=teamOf(r,i.teamId);need(t,'Team not found.',404);
    if(action==='revoke')isCaptain(t);else need(i.recipient.id===id,'Only the recipient may respond.',403);
    need(i.status==='Pending','This invitation is no longer outstanding.',409);
    editable(d,r,t.id);
    if(action==='accept'){
      need(t.roster.length<4,'The team already has four accepted members.');
      need(!teamFor(r,t.eventCode,id),'You already belong to a team in this competition.',409);
      t.roster.push(identity(actor));inviteOutcome(r,i,'Accepted',now);expireOther(r,t.eventCode,id,now,i.id);
    }else inviteOutcome(r,i,action==='decline'?'Declined':'Revoked',now);
  }else if(action==='leave'||action==='transfer'){
    participant();const t=editable(d,r,body.teamId);
    need(t.roster.some(m=>m.id===id),'You are not a member of this team.',403);
    if(action==='leave'){
      need(id!==t.captainId,'Transfer captaincy before leaving the team.');
      t.roster=t.roster.filter(m=>m.id!==id);
    }else{
      isCaptain(t);need(body.memberId!==id&&t.roster.some(m=>m.id===body.memberId),'Select another accepted member.');
      t.captainId=body.memberId;
    }
  }else if(action==='enter'){
    participant();const event=eventOpen(d,body.eventCode);
    let t,roster;
    if(event.format==='Competition'){
      t=editable(d,r,body.teamId);need(t.eventCode===event.code,'Team belongs to another competition.');isCaptain(t);
      need(t.roster.length>=2&&t.roster.length<=4,'A competition entry requires 2 to 4 accepted members.');
      roster=structuredClone(t.roster);
    }else{need(!body.teamId,'Workshops take individual entries.');roster=[identity(actor)];}
    need(!roster.some(m=>activeFor(r,event.code,m.id)),'A member already has an active entry for this event.',409);
    // Existing eligible claims must fill vacancies before any new applicant.
    settle(d,r);
    const available=stats(r,event).vacancies>0;
    const e={id:nextId(r,'E'),sequence:r.sequence,eventCode:event.code,teamId:t?.id||null,teamName:t?.name||null,captainId:t?.captainId||null,captain:t?identity(captain(t)):null,roster,division:(t?captain(t):actor).division,submittedAt:now,confirmedAt:null,status:'Waiting',updatedAt:now,withdrawalReason:null};
    if(available){need(!blockers(r,e).length,'Request declined: at least one member already has five confirmed entries.',409);e.status='Confirmed';e.confirmedAt=now;}
    r.entries.push(e);if(t)expireTeam(r,t.id,now);
    entryNotice(r,e,now,e.status==='Confirmed'?'Entry confirmed':'Added to waiting list');
  }else if(action==='withdraw'){
    const e=r.entries.find(e=>e.id===body.entryId);need(e,'Entry not found.',404);
    const event=d.events.find(x=>x.code===e.eventCode);
    const owner=actor.role==='organizer'&&event?.ownerId===id;
    const entrant=actor.role==='participant'&&(e.teamId?e.captainId===id:e.roster[0].id===id);
    need(owner||entrant,'Only the entrant, recorded captain or event owner may withdraw.',403);
    if(e.status==='Withdrawn')return d;
    need(active(e),'This entry is not active.',409);eventOpen(d,e.eventCode);
    const reason=owner?nonblank(body.reason,'Withdrawal reason',500):null;
    e.status='Withdrawn';e.updatedAt=now;e.withdrawalReason=reason;
    entryNotice(r,e,now,'Entry withdrawn',reason);settle(d,r);
  }else if(action==='read'){
    participant();const n=r.notices.find(n=>n.id===body.noticeId);need(n&&n.recipientId===id,'Notice not found.',404);
    if(n.read)return d;n.read=true;
  }else need(false,'Unknown registration action.',404);
  return {...d,registration:r};
}
// Expire every crossed boundary at its actual festival closing minute, not the final
// requested clock. Confirmations remain and continue consuming allowance.
export function advanceRegistrationClock(d,clock){
  const next=advanceClock(d,clock),r=copy(d);
  const closing=d.events.filter(e=>e.published&&e.closing>d.clock&&e.closing<=next.clock).sort((a,b)=>cmp(a.closing,b.closing)||cmp(a.code,b.code));
  for(const event of closing){
    for(const i of r.invitations)if(i.eventCode===event.code)inviteOutcome(r,i,'Expired',event.closing);
    for(const e of r.entries)if(e.eventCode===event.code&&e.status==='Waiting'){
      e.status='Expired';e.updatedAt=event.closing;entryNotice(r,e,event.closing,'Waiting-list entry expired');
    }
  }
  return {...next,registration:r};
}
export function eventRegistration(d,event,actor){
  const r=regOf(d),result=stats(r,event);
  if(actor?.role==='participant'){
    const entry=activeFor(r,event.code,actor.id),team=teamFor(r,event.code,actor.id);
    return {...result,myStatus:entry?.status||r.entries.filter(e=>e.eventCode===event.code&&includes(e,actor.id)).at(-1)?.status||'Not entered',myEntry:entry||null,myTeam:team?publicTeam(r,team):null};
  }
  return result;
}
export function participantRegistration(d,actor){
  const r=regOf(d),id=actor.id,H=r.entries.filter(e=>includes(e,id)).slice().reverse(),notices=r.notices.filter(n=>n.recipientId===id).slice().reverse();
  return {confirmed:allowance(r,id),remaining:5-allowance(r,id),history:H,teams:r.teams.filter(t=>t.roster.some(m=>m.id===id)).map(t=>publicTeam(r,t)),invitations:r.invitations.filter(i=>i.sender.id===id||i.recipient.id===id).map(i=>({...i,direction:i.recipient.id===id?'Received':'Sent'})).reverse(),notices,unread:notices.filter(n=>!n.read).length};
}
export function organizerRegistration(d,event,actor){
  need(event&&event.ownerId===actor.id,'You may inspect only your own events.',403);
  const r=regOf(d),queue=orderedClaims(r,event.code).map((e,i)=>({...e,position:i+1,blockingMembers:blockers(r,e)}));
  return {...stats(r,event),queue,entries:r.entries.filter(e=>e.eventCode===event.code).slice().reverse()};
}
