import test from 'node:test';
import assert from 'node:assert/strict';
import {minute,day,shift,finalDate,state,eventFields,checkPublication,changeEvent,changeSettings,advanceClock,catalog,deadlines,counts} from '../server/rules.js';
const clock='2030-06-01T10:00',firstDate='2030-06-12';
const base={code:'W1',title:'React Lab',description:'Hands-on lab',format:'Workshop',capacity:24,fee:6500,opening:'2030-06-02T10:00',closing:'2030-06-03T10:00'};
const e=(over={})=>({...base,ownerId:'org1',published:true,...over});
const doc=(events=[],extra={})=>({title:'Festival',firstDate,clock,datesLocked:false,events,...extra});
const request=(action,code,body={},ownerId='org1')=>({action,code,body,ownerId});
test('one-minute calendar precision and three consecutive days',()=>{
 assert.equal(minute(clock),clock);assert.equal(finalDate('2030-12-31'),'2031-01-02');
 assert.throws(()=>minute(clock+':01'));assert.throws(()=>minute('2030-02-30T10:00'));assert.throws(()=>day('2030-13-01'));
});
test('P33 bounds and strict first date closing',()=>{
 assert.deepEqual(eventFields(base,firstDate),base);
 for(const patch of [{code:'w1'},{code:'W-1'},{code:'W 1'},{title:' '},{description:''},{format:'Seminar'},{capacity:0},{capacity:25},{capacity:2.5},{fee:-1},{fee:6501},{fee:1.5},{opening:base.closing},{closing:firstDate+'T00:00'}])assert.throws(()=>eventFields({...base,...patch},firstDate));
 assert.doesNotThrow(()=>eventFields({...base,capacity:1,fee:0,closing:'2030-06-11T23:59'},firstDate));
});
test('state boundaries are half-open and draft stays draft',()=>{
 assert.equal(state(e(),base.opening),'Open');assert.equal(state(e(),base.closing),'Closed');
 assert.equal(state(e(),shift(base.opening,-1)),'Upcoming');assert.equal(state(e(),shift(base.closing,-1)),'Open');assert.equal(state(e({published:false}),base.closing),'Draft');
});
test('third future same-fee workshop is rejected across full calendar',()=>{
 assert.throws(()=>checkPublication([e(),e({code:'W2'}),e({code:'W3'})]),/more than two/);
});
test('boundary touching, different fee, competitions and drafts are exempt',()=>{
 assert.doesNotThrow(()=>checkPublication([e(),e({code:'W2'}),e({code:'W3',opening:base.closing,closing:shift(base.closing,60)}),e({code:'W4',fee:500}),e({code:'C1',format:'Competition'}),e({code:'W5',published:false})]));
});
test('new record is draft, code unique, owner immutable',()=>{
 const updated=changeEvent(doc(),request('create',null,{...base,ownerId:'org2',published:true}));
 assert.equal(updated.events[0].published,false);assert.equal(updated.events[0].ownerId,'org1');
 assert.throws(()=>changeEvent(updated,request('create',null,base)),/already exists/);
 assert.throws(()=>changeEvent(updated,request('edit','W1',{code:'X'})),/immutable/);
 assert.throws(()=>changeEvent(updated,request('edit','W1',{title:'No'},'org2')),/owner/);
});
test('rejected publish leaves existing data unchanged and unpublish frees slot',()=>{
 const original=doc([e(),e({code:'W2'}),e({code:'W3',published:false})]);
 const snapshot=structuredClone(original);
 assert.throws(()=>changeEvent(original,request('publish','W3')),/overlap/);assert.deepEqual(original,snapshot);
 const after=changeEvent(original,request('unpublish','W2'));
 const success=changeEvent(after,request('publish','W3'));
 assert.equal(success.events[2].published,true);assert.equal(success.datesLocked,true);
});
test('rejected published edit leaves old data unchanged',()=>{
 const original=doc([e(),e({code:'W2'}),e({code:'W3',fee:1000})]);const snapshot=structuredClone(original);
 assert.throws(()=>changeEvent(original,request('edit','W3',{fee:6500})),/overlap/);assert.deepEqual(original,snapshot);
});
test('publication and unpublication rejected from opening onward',()=>{
 const original=doc([e(),e({code:'W2',published:false})],{clock:base.opening});
 assert.throws(()=>changeEvent(original,request('unpublish','W1')),/before opening/);
 assert.throws(()=>changeEvent(original,request('publish','W2')),/before opening/);
});
test('published opened record permits title and description only, drafts reschedule',()=>{
 const original=doc([e(),e({code:'W2',published:false})],{clock:base.opening});
 assert.equal(changeEvent(original,request('edit','W1',{title:'New'})).events[0].title,'New');
 for(const patch of [{fee:100},{capacity:10},{format:'Competition'},{opening:shift(base.opening,1)},{closing:shift(base.closing,1)}])assert.throws(()=>changeEvent(original,request('edit','W1',patch)),/only Title/);
 assert.equal(changeEvent(original,request('edit','W2',{opening:shift(base.opening,2)})).events[1].opening,shift(base.opening,2));
});
test('date locks permanently even after unpublishing',()=>{
 const original=doc([e({published:false})]);
 const published=changeEvent(original,request('publish','W1'));
 const draft=changeEvent(published,request('unpublish','W1'));
 assert.equal(draft.datesLocked,true);assert.throws(()=>changeSettings(draft,{title:'F',firstDate:'2030-06-13'}),/locked/);
 assert.equal(changeSettings(draft,{title:'New title',firstDate}).title,'New title');
});
test('unlocked calendar rejects change invalidating drafts',()=>{
 assert.throws(()=>changeSettings(doc([e({published:false})]),{title:'F',firstDate:'2030-06-03'}),/Closing/);
});
test('clock cannot stay same or regress and can cross several boundaries',()=>{
 const original=doc([e(),e({code:'W2',opening:shift(clock,-10),closing:shift(clock,10)})]);
 assert.throws(()=>advanceClock(original,clock));assert.throws(()=>advanceClock(original,shift(clock,-1)));
 const next=advanceClock(original,base.closing);
 assert.deepEqual(counts(next.events,next.clock),{Upcoming:0,Open:0,Closed:2,Draft:0});
});
const collection=[e({code:'B2'}),e({code:'B10'}),e({code:'Z',opening:shift(clock,-150),closing:shift(clock,-1)}),e({code:'OPEN',opening:clock,closing:shift(clock,1)}),e({code:'A',published:false}),e({code:'C3',title:'AI Lab',format:'Competition',fee:1000}),e({code:'C4',title:'AI Lab',format:'Competition',fee:1000}),e({code:'C5',title:'AI Lab',format:'Competition',fee:1000}),e({code:'C6',title:'AI Lab',format:'Competition',fee:1000})];
test('default state order and descending text code tie, drafts excluded, 6 per page',()=>{
 const result=catalog(collection,clock);
 assert.equal(result.total,8);assert.equal(result.items.length,6);
 assert.deepEqual(result.items.map(x=>x.code),['C6','C5','C4','C3','B2','B10']);
 assert.deepEqual(catalog(collection,clock,{page:2}).items.map(x=>x.code),['OPEN','Z']);
});
test('trimmed case-insensitive search + format + state combined and empty state',()=>{
 assert.equal(catalog(collection,clock,{search:'  ai LAB ',format:'Competition',state:'Upcoming'}).total,4);
 assert.equal(catalog(collection,clock,{search:'AI Lab',format:'Workshop'}).total,0);
});
test('explicit fee/closing sort replaces state grouping and retains descending text tie',()=>{
 assert.equal(catalog(collection,clock,{sort:'closeAsc'}).items[0].code,'Z');
 assert.equal(catalog(collection,clock,{sort:'closeDesc'}).items[0].code,'C6');
 assert.deepEqual(catalog(collection,clock,{sort:'feeAsc'}).items.slice(0,4).map(x=>x.code),['C6','C5','C4','C3']);
 assert.equal(catalog(collection,clock,{sort:'feeDesc'}).items[0].code,'Z');
});
test('home deadlines exclude closing exactly at clock, include upcoming and tie by code',()=>{
 assert.deepEqual(deadlines([...collection,e({code:'AT',opening:shift(clock,-1),closing:clock})],clock).map(x=>x.code),['OPEN','C6','C5']);
});
