import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import {chromium} from 'playwright';
import {makeApp} from '../server/app.js';
import {Festival,User,Session} from '../server/db.js';
test('Task 2 actual browser: participant team and entry workflow, notices, organizer withdrawal, desktop/mobile (mock database)',{timeout:120000},async t=>{
 const password='fixture-browser-only-password',passwordHash=await bcrypt.hash(password,4);
 const users=[{_id:'a',name:'Alice',email:'a@test.local',role:'participant',division:'B'},{_id:'b',name:'Bilal',email:'b@test.local',role:'participant',division:'A'},{_id:'o',name:'Owner',email:'o@test.local',role:'organizer'},{_id:'x',name:'Other',email:'x@test.local',role:'organizer'}].map(u=>({...u,passwordHash,university:'COMSATS'}));
 const e=(code,format)=>({code,title:code==='W1'?'Open workshop':'Open competition',description:'Demo',ownerId:'o',published:true,format,capacity:1,fee:0,opening:'2030-06-01T09:00',closing:'2030-06-01T11:00'});
 const initial={_id:'P33',title:'TechFest',firstDate:'2030-06-12',clock:'2030-06-01T10:00',datesLocked:true,version:0,events:[e('W1','Workshop'),e('C1','Competition')]};
 let db=structuredClone(initial);const sessions=new Map(),q=v=>({lean:async()=>structuredClone(v),select:()=>q(v),sort:()=>q(v),then:(r,j)=>Promise.resolve(v).then(r,j)});
 t.mock.method(Festival,'findById',()=>q(structuredClone(db)));t.mock.method(Festival,'updateOne',async(f,u)=>{if(f.version!==db.version)return {modifiedCount:0};Object.assign(db,structuredClone(u.$set));db.version++;return {modifiedCount:1}});
 t.mock.method(User,'findOne',f=>q(users.find(u=>u.email===f.email)||null));t.mock.method(User,'findById',id=>q(users.find(u=>u._id===id)||null));
 t.mock.method(Session,'findOne',f=>q(sessions.get(f.tokenHash)||null));t.mock.method(Session,'create',async s=>{sessions.set(s.tokenHash,s);return s});t.mock.method(Session,'deleteOne',async f=>sessions.delete(f.tokenHash));
 const server=makeApp().listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port,executable=process.env.P33_CHROMIUM_EXECUTABLE,errors=[];
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  db=structuredClone(initial);sessions.clear();
  const browser=await chromium.launch({headless:true,...(executable?{executablePath:executable,args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process']}:{})});t.after(()=>browser.close());
  const context=await browser.newContext({viewport}),page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
  async function go(path,title){await page.goto(base+path);await page.getByRole('heading',{name:title,exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+path)}
  async function signIn(id){await go('/sign-in','Sign In');await page.getByLabel('Email',{exact:true}).fill(id+'@test.local');await page.getByLabel('Password',{exact:true}).fill(password);await page.locator('form').getByRole('button',{name:'Sign In',exact:true}).click();await page.getByRole('heading',{name:id==='o'||id==='x'?'Organizer Dashboard':'Participant Dashboard',exact:true}).waitFor();}
  async function signOut(){if(viewport.width<1000)await page.getByRole('button',{name:'Toggle menu'}).click();await page.getByRole('button',{name:'Sign Out'}).click();await page.getByRole('heading',{name:'Home',exact:true}).waitFor()}
  await signIn('a');await go('/events/W1','Event Details');await page.getByRole('button',{name:'Request Place'}).click();await page.getByText('Request processed. Check your status and notices.').waitFor();await page.getByRole('button',{name:'Withdraw Entry'}).waitFor();
  await go('/teams?event=C1','My Teams');await page.getByLabel('Team name').fill('Alpha');await page.getByRole('button',{name:'Form Team'}).click();await page.getByRole('heading',{name:'Alpha',exact:true}).waitFor();
  await page.getByLabel('Invite participant by email').fill('b@test.local');await page.getByRole('button',{name:'Invite',exact:true}).click();await page.getByText('Invitation sent.').waitFor();await signOut();
  await signIn('b');await go('/teams','My Teams');await page.getByRole('button',{name:'Accept',exact:true}).click();await page.getByRole('heading',{name:'Alpha',exact:true}).waitFor();
  await go('/events/W1','Event Details');await page.getByRole('button',{name:'Join Waiting List'}).click();await page.getByRole('button',{name:'Withdraw Entry'}).waitFor();await signOut();
  await signIn('a');await go('/teams','My Teams');await page.getByRole('button',{name:'Enter Team',exact:true}).click();await page.getByText('Roster and captaincy are locked by an active entry.').waitFor();
  await go('/entries','My Entries');await page.getByText('Alpha',{exact:true}).waitFor();await go('/notices','Notices');await page.getByRole('button',{name:'Mark as read'}).first().click();await page.waitForFunction(()=>document.querySelectorAll('.notice-item.unread').length<document.querySelectorAll('.notice-item').length);await page.reload();await page.getByRole('heading',{name:'Notices',exact:true}).waitFor();
  await signOut();await signIn('o');await go('/organizer/entries/W1','Event Entries — W1');await page.getByRole('heading',{name:'Ordered waiting claims'}).waitFor();
  const alice=db.registration.entries.find(e=>e.eventCode==='W1'&&e.roster[0].id==='a');await page.locator('tr').filter({hasText:alice.id}).getByRole('button',{name:'Withdraw Entry',exact:true}).click();
  await page.getByLabel('Withdrawal reason').fill('Test withdrawal');await page.getByRole('button',{name:'Confirm Withdrawal'}).click();await page.getByText('Entry withdrawn and eligible queues settled.').waitFor();
  assert.equal(db.registration.entries.find(e=>e.eventCode==='W1'&&e.roster[0].id==='b').status,'Confirmed');
  await context.close();await browser.close();
 }
 assert.deepEqual(errors,[]);
});
