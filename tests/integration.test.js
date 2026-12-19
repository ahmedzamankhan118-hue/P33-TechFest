import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {MongoMemoryServer} from 'mongodb-memory-server';
import {makeApp} from '../server/app.js';
import {seed} from '../server/seed.js';
import {Festival,Session} from '../server/db.js';
import {shift} from '../server/rules.js';

// Always runs in a brand-new database. A provided URI is never used with its original DB name.
test('MERN API: seed, sessions, ownership, validation, concurrency, catalog, admin and participant', {timeout:180000}, async t=>{
 let mongo,server,connected=false;
 const dbName='p33_test_'+crypto.randomBytes(8).toString('hex');
 t.after(async()=>{
   if(server)await new Promise(resolve=>server.close(resolve));
   if(connected){await mongoose.connection.dropDatabase();await mongoose.disconnect();}
   if(mongo)await mongo.stop();
 });
 const external=process.env.P33_TEST_MONGO_URI;
 if(!external)mongo=await MongoMemoryServer.create();
 await mongoose.connect(external||mongo.getUri(),{dbName,serverSelectionTimeoutMS:15000});connected=true;
 const pass=crypto.randomBytes(18).toString('hex');
 Object.assign(process.env,{SEED_DEMO:'true',FESTIVAL_CLOCK:'2030-06-01T10:00',FESTIVAL_FIRST_DATE:'2030-06-12',ADMIN_EMAIL:'admin@local.test',ADMIN_PASSWORD:pass,ORGANIZER1_EMAIL:'one@local.test',ORGANIZER1_PASSWORD:pass,ORGANIZER2_EMAIL:'two@local.test',ORGANIZER2_PASSWORD:pass,PARTICIPANT_EMAIL:'demo@local.test',PARTICIPANT_PASSWORD:pass});
 await seed();await Session.init();
 server=makeApp().listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 const client=()=>({cookie:''});
 async function req(c,path,method='GET',body,expected=200){
   const res=await fetch(url+'/api'+path,{method,headers:{...(c.cookie?{Cookie:c.cookie}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body)});
   const set=res.headers.get('set-cookie');if(set)c.cookie=set.split(';')[0];
   const json=await res.json();assert.equal(res.status,expected,method+' '+path+': '+JSON.stringify(json));return json;
 }
 const visitor=client(),admin=client(),org1=client(),org2=client(),participant=client(),judge=client();
 const home=await req(visitor,'/home');assert.equal(home.publishedCount,8);
 assert.equal(home.festival.datesLocked,true);assert.equal(home.deadlines.length,3);
 assert.equal((await req(visitor,'/events')).items.length,6);
 assert.equal((await req(visitor,'/events?page=2')).items.length,2);
 assert.equal((await req(visitor,'/events?search=%20REACT%20&format=Workshop')).total,1);
 await req(visitor,'/admin','GET',undefined,401);
 for(const [c,email,role] of [[admin,process.env.ADMIN_EMAIL,'admin'],[org1,process.env.ORGANIZER1_EMAIL,'organizer'],[org2,process.env.ORGANIZER2_EMAIL,'organizer']]){
   const r=await req(c,'/sign-in','POST',{email,password:pass});assert.equal(r.user.role,role);assert.equal(r.user.passwordHash,undefined);
 }
 const initial=await req(admin,'/admin');assert.equal(initial.accountCounts.organizer,2);
 for(const s of ['Upcoming','Open','Closed'])assert.ok(initial.counts[s]>0);
 await req(org1,'/admin','GET',undefined,403);await req(org1,'/organizer/events/W102','PATCH',{title:'Forbidden'},403);
 await req(admin,'/admin/settings','PATCH',{title:'Test',firstDate:'2031-01-01'},400);
 await req(admin,'/admin/clock','POST',{clock:home.festival.clock},400);
 const opening=shift(home.festival.clock,60),closing=shift(home.festival.clock,1440);
 const draft={code:'WTEST',title:'Test Workshop',description:'Test',format:'Workshop',fee:1200,capacity:24,opening,closing};
 await req(org1,'/organizer/events','POST',{...draft,capacity:25},400);
 await req(org1,'/organizer/events','POST',draft);
 await req(visitor,'/events/WTEST','GET',undefined,404);await req(org2,'/events/WTEST','GET',undefined,404);
 assert.equal((await req(org1,'/events/WTEST')).event.state,'Draft');
 assert.equal((await req(admin,'/events/WTEST')).event.state,'Draft');
 const before=await Festival.findById('P33').lean();
 await req(org1,'/organizer/events/WTEST/publish','POST',{},400);
 assert.deepEqual(await Festival.findById('P33').lean(),before);
 await req(org2,'/organizer/events/W102/unpublish','POST',{});
 await req(org1,'/organizer/events/WTEST/publish','POST',{});
 await req(org1,'/organizer/events/WTEST/unpublish','POST',{});
 // One slot left; two concurrent publication attempts cannot both win.
 await req(org2,'/organizer/events','POST',{...draft,code:'WOTHER'});
 const concurrentBefore=await req(visitor,'/home');
 const results=await Promise.all([org1,org2].map((c,i)=>fetch(url+'/api/organizer/events/'+(i?'WOTHER':'WTEST')+'/publish',{method:'POST',headers:{Cookie:c.cookie,'Content-Type':'application/json'},body:'{}'})));
 assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);
 assert.equal((await req(visitor,'/home')).publishedCount,concurrentBefore.publishedCount+1);
 await req(visitor,'/register','POST',{name:'Wrong',email:'wrong@local.test',password:pass,university:'COMSATS',division:'A',role:'admin'},403);
 await req(participant,'/register','POST',{name:'Student',email:' STUDENT@local.test ',password:pass,university:'COMSATS',division:'A'});
 await req(visitor,'/register','POST',{name:'Other',email:'student@LOCAL.test',password:pass,university:'U',division:'B'},409);
 await req(participant,'/profile','PATCH',{name:'Student Updated',university:'COMSATS Abbottabad'});
 assert.equal((await req(participant,'/profile')).user.name,'Student Updated');
 await req(participant,'/profile','PATCH',{name:'No',university:'U',division:'C'},403);
 await req(participant,'/organizer','GET',undefined,403);
 await req(admin,'/admin/users','POST',{name:'Judge',email:'judge@local.test',password:pass,role:'judge'},201);
 await req(judge,'/sign-in','POST',{email:'judge@local.test',password:pass});
 assert.equal((await req(judge,'/me')).user.role,'judge');
 await req(judge,'/admin','GET',undefined,403);await req(judge,'/organizer','GET',undefined,403);
 // Task 2: dedicated participant, team invitation, simultaneous duplicate requests,
 // persistent entries, notice reads and organizer inspection.
 const demo=client();
 await req(demo,'/sign-in','POST',{email:process.env.PARTICIPANT_EMAIL,password:pass});
 const post=(c,a,b,expected=200)=>req(c,'/registration/'+a,'POST',b,expected);
 await post(demo,'enter',{eventCode:'W101'});
 const dups=await Promise.all([0,1].map(()=>fetch(url+'/api/registration/enter',{method:'POST',headers:{Cookie:participant.cookie,'Content-Type':'application/json'},body:JSON.stringify({eventCode:'W101'})})));
 assert.deepEqual(dups.map(r=>r.status).sort(),[200,409]);
 await post(demo,'form',{eventCode:'C201',name:'Integration Team'});
 let data=await req(demo,'/registration');const team=data.teams[0];
 await post(demo,'invite',{teamId:team.id,email:'student@local.test'});
 data=await req(participant,'/registration');const invitation=data.invitations[0];
 await post(participant,'accept',{invitationId:invitation.id});
 await post(demo,'enter',{eventCode:'C201',teamId:team.id});
 data=await req(participant,'/registration');assert.equal(data.confirmed,2);
 const entry=data.history.find(e=>e.eventCode==='C201');assert.equal(entry.roster.length,2);
 await req(org2,'/organizer/entries/C201','GET',undefined,403);
 const owned=await req(org1,'/organizer/entries/C201');assert.equal(owned.occupancy,1);
 await post(org1,'withdraw',{entryId:entry.id,reason:'Integration test withdrawal'});
 data=await req(participant,'/registration');assert.equal(data.confirmed,1);
 const notice=data.notices[0];assert.equal(notice.reason,'Integration test withdrawal');
 await post(participant,'read',{noticeId:notice.id});
 assert.equal((await req(participant,'/registration')).notices.find(n=>n.id===notice.id).read,true);
 // Cross both opening and closing boundaries in a single advance.
 await req(admin,'/admin/clock','POST',{clock:closing});
 const details=await req(visitor,'/events/W101');assert.equal(details.event.state,'Closed');
 await req(org1,'/organizer/events/W101','PATCH',{fee:2},400);
 await req(org1,'/organizer/events/W101','PATCH',{title:'Updated React Lab'});
 await req(org1,'/organizer/events/W101/unpublish','POST',{},400);
 const oldCookie=org1.cookie;await req(org1,'/sign-out','POST',{});
 await req({cookie:oldCookie},'/organizer','GET',undefined,401);
 // Check all direct React routes return the built shell (requires npm run build first).
 for(const p of ['/','/events','/events/W101','/sign-in','/register','/participant','/profile','/organizer','/manage-events','/admin','/users','/judge','/teams','/entries','/notices','/organizer/entries/C201']){
   const response=await fetch(url+p);assert.equal(response.status,200,p);assert.match(await response.text(),/id="root"/);
 }
});
