import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import {makeApp} from '../server/app.js';
import {Festival,User,Session} from '../server/db.js';

// Test double for the database only: sends actual HTTP requests through Express.
// This does not replace the separate real-MongoDB integration test.
test('HTTP authorization, authentication, draft visibility and rejected write (mocked persistence)',async t=>{
 const pass='local-test-only-not-a-real-password',passwordHash=await bcrypt.hash(pass,4);
 const users=[{_id:'o1',name:'One',email:'one@test.local',role:'organizer',passwordHash},{_id:'o2',name:'Two',email:'two@test.local',role:'organizer',passwordHash},{_id:'a1',name:'Admin',email:'admin@test.local',role:'admin',passwordHash}];
 const base={title:'Workshop',description:'Learn',format:'Workshop',capacity:24,fee:500,opening:'2030-06-02T10:00',closing:'2030-06-03T10:00',published:true};
 const db={_id:'P33',title:'TechFest',firstDate:'2030-06-12',clock:'2030-06-01T10:00',datesLocked:true,version:0,events:[{...base,code:'W1',ownerId:'o1'},{...base,code:'W2',ownerId:'o2'},{...base,code:'W3',ownerId:'o1',published:false}]};
 const sessions=new Map();
 const query=value=>({lean:async()=>structuredClone(value),select:()=>query(value),sort:()=>query(value),then:(resolve,reject)=>Promise.resolve(value).then(resolve,reject)});
 t.mock.method(User,'findOne',q=>query(users.find(u=>u.email===q.email)||null));
 t.mock.method(User,'findById',id=>query(users.find(u=>u._id===id)||null));
 t.mock.method(Session,'findOne',q=>query(sessions.get(q.tokenHash)||null));
 t.mock.method(Session,'create',async s=>{sessions.set(s.tokenHash,s);return s});
 t.mock.method(Session,'deleteOne',async q=>{sessions.delete(q.tokenHash);return {deletedCount:1}});
 t.mock.method(Festival,'findById',()=>query(db));
 t.mock.method(Festival,'updateOne',async(q,update)=>{if(q.version!==db.version)return {modifiedCount:0};Object.assign(db,structuredClone(update.$set));db.version++;return {modifiedCount:1}});
 const server=makeApp().listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 t.after(()=>new Promise(r=>server.close(r)));
 const baseURL='http://127.0.0.1:'+server.address().port;
 async function request(path,{method='GET',body,cookie,status=200}={}){
   const res=await fetch(baseURL+'/api'+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
   const json=await res.json();assert.equal(res.status,status,JSON.stringify(json));
   return {data:json,cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 assert.equal((await request('/home')).data.publishedCount,2);
 assert.equal((await request('/events')).data.total,2);
 await request('/events/W3',{status:404});await request('/admin',{status:401});
 await request('/sign-in',{method:'POST',body:{email:'one@test.local',password:'incorrect'},status:401});
 const {data,cookie}=await request('/sign-in',{method:'POST',body:{email:' ONE@TEST.LOCAL ',password:pass}});
 assert.equal(data.user.role,'organizer');assert.equal(data.user.passwordHash,undefined);assert.ok(cookie);
 await request('/admin',{cookie,status:403});
 assert.equal((await request('/events/W3',{cookie})).data.event.state,'Draft');
 await request('/organizer/events/W2',{method:'PATCH',body:{title:'Unauthorized'},cookie,status:403});
 const snapshot=structuredClone(db);
 await request('/organizer/events/W3/publish',{method:'POST',body:{},cookie,status:400});
 assert.deepEqual(db,snapshot);
 await request('/sign-out',{method:'POST',body:{},cookie});
 await request('/organizer',{cookie,status:401});
});
