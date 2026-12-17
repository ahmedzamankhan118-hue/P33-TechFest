export const FORMATS = ['Workshop', 'Competition'];
export const STATES = ['Upcoming', 'Open', 'Closed', 'Draft'];
export const ROLES = ['participant','organizer','judge','admin'];
export class RuleError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function need(condition, message, status = 400) {
  if (!condition) throw new RuleError(message, status);
}
export function nonblank(v, name, max = 200) {
  need(typeof v === 'string' && v.trim().length > 0, name + ' is required.');
  need(v.trim().length <= max, name + ' is too long.');
  return v.trim();
}
// Canonical local Pakistan timestamps; no UTC conversion on user-provided values.
// YYYY-MM-DDTHH:mm can be compared lexicographically for chronological order.
export function minute(v, name='Date and time') {
  need(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v), name+' must have one-minute precision.');
  const d = new Date(v + ':00Z');
  need(!Number.isNaN(d.getTime()) && d.toISOString().slice(0,16) === v, name+' is invalid.');
  return v;
}
export function day(v) {
  need(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v), 'First date must be a calendar date.');
  minute(v+'T00:00','First date'); return v;
}
export function shift(v, mins) {
  const d = new Date(minute(v)+':00Z');
  d.setUTCMinutes(d.getUTCMinutes()+mins);
  return d.toISOString().slice(0,16);
}
export function finalDate(date) { return shift(day(date)+'T00:00', 2880).slice(0,10); }
export function pakistanNow() { return new Date(Date.now()+5*3600000).toISOString().slice(0,16); }
export function state(e, clock) {
  if (!e.published) return 'Draft';
  if (clock < e.opening) return 'Upcoming';
  if (clock < e.closing) return 'Open';
  return 'Closed';
}
export function eventFields(input, firstDate) {
  const code = nonblank(input.code,'Event code',40);
  need(/^[A-Z0-9]+$/.test(code), 'Event code must contain uppercase English letters and digits only.');
  const title = nonblank(input.title,'Title');
  const description = nonblank(input.description,'Description',5000);
  need(FORMATS.includes(input.format), 'Format must be Workshop or Competition.');
  need(Number.isInteger(input.capacity) && input.capacity >= 1 && input.capacity <= 24, 'Capacity must be a whole number from 1 to 24.');
  need(Number.isInteger(input.fee) && input.fee >= 0 && input.fee <= 6500, 'Entry fee must be a whole number from PKR 0 to 6,500.');
  const opening = minute(input.opening,'Opening time'), closing = minute(input.closing,'Closing time');
  need(opening < closing,'Opening time must precede closing time.');
  need(closing < day(firstDate)+'T00:00','Closing must be strictly before the first festival date at 00:00 PKT.');
  return {code,title,description,format:input.format,capacity:input.capacity,fee:input.fee,opening,closing};
}
export function checkPublication(events) {
  const groups = new Map();
  for (const e of events) {
    if (!e.published || e.format !== 'Workshop') continue;
    if (!groups.has(e.fee)) groups.set(e.fee,[]);
    groups.get(e.fee).push([e.opening,1],[e.closing,-1]);
  }
  for (const [fee, points] of groups) {
    // Endpoints are half-open: a closing is processed before an opening at the same minute.
    points.sort((a,b)=>a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1]-b[1]);
    let count=0;
    for (const [,delta] of points) {
      count+=delta;
      need(count<=2,'Publication rejected: more than two published workshops with entry fee PKR '+fee+' would overlap.');
    }
  }
}
export function changeEvent(doc, {action,code,body={},ownerId}) {
  const events=doc.events.map(e=>({...e}));
  if (action==='create') {
    const event=eventFields(body,doc.firstDate);
    need(!events.some(e=>e.code===event.code),'Event code already exists.',409);
    events.push({...event,ownerId,published:false});
    return {...doc,events};
  }
  const i=events.findIndex(e=>e.code===code);
  need(i>=0,'Event not found.',404);
  let e=events[i];
  need(e.ownerId===ownerId,'Only the owner may change this event.',403);
  if(action==='edit') {
    need(body.code===undefined || body.code===e.code,'Event code is immutable.');
    const fields=eventFields({...e,...body,code:e.code},doc.firstDate);
    if(e.published && doc.clock>=e.opening) {
      for(const f of ['format','capacity','fee','opening','closing'])
        need(fields[f]===e[f],'After opening, only Title and Description may be edited.');
    }
    e={...e,...fields};
  } else if(action==='publish' || action==='unpublish') {
    need(doc.clock<e.opening,'Publishing or unpublishing is permitted only before opening.');
    need(action==='publish' ? !e.published : e.published,action==='publish'?'Event is already published.':'Event is already a draft.');
    e={...e,published:action==='publish'};
  } else throw new RuleError('Unknown action.');
  events[i]=e;
  checkPublication(events);
  return {...doc,events,datesLocked:doc.datesLocked || e.published};
}
export function changeSettings(doc, body) {
  const title=nonblank(body.title,'Festival title');
  const firstDate=day(body.firstDate);
  need(!doc.datesLocked || firstDate===doc.firstDate,'Festival dates are permanently locked after first publication.');
  for(const e of doc.events) eventFields(e,firstDate);
  return {...doc,title,firstDate};
}
export function advanceClock(doc, clock) {
  const next=minute(clock,'Festival clock');
  need(next>doc.clock,'Festival clock must advance to a later date and time.');
  return {...doc,clock:next};
}
const textCmp=(a,b)=>a<b?-1:a>b?1:0;
const codeTie=(a,b)=>textCmp(b.code,a.code);
const closeCmp=(a,b)=>textCmp(a.closing,b.closing);
export function catalog(events,clock,q={}) {
  const query=typeof q.search==='string'?q.search.trim().toLowerCase():'';
  const filtered=events.filter(e=>e.published).map(e=>({...e,state:state(e,clock)}))
    .filter(e=>e.title.toLowerCase().includes(query) && (!q.format||e.format===q.format) && (!q.state||e.state===q.state));
  const order=q.sort;
  filtered.sort((a,b)=>{
    let result;
    if(order==='feeAsc') result=a.fee-b.fee;
    else if(order==='feeDesc') result=b.fee-a.fee;
    else if(order==='closeAsc') result=closeCmp(a,b);
    else if(order==='closeDesc') result=closeCmp(b,a);
    else result=STATES.indexOf(a.state)-STATES.indexOf(b.state)||closeCmp(a,b);
    return result||codeTie(a,b);
  });
  const total=filtered.length, pages=Math.max(1,Math.ceil(total/6));
  const n=Number(q.page),page=Math.max(1,Math.min(pages,Number.isInteger(n)?n:1));
  return {total,pages,page,items:filtered.slice((page-1)*6,page*6)};
}
export function deadlines(events,clock) {
  return events.filter(e=>e.published&&e.closing>clock).sort((a,b)=>closeCmp(a,b)||codeTie(a,b)).slice(0,3).map(e=>({...e,state:state(e,clock)}));
}
export function counts(events,clock) {
  return Object.fromEntries(STATES.map(s=>[s,events.filter(e=>state(e,clock)===s).length]));
}
