import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import {chromium} from 'playwright';
import {makeApp} from '../server/app.js';
import {Festival,User,Session} from '../server/db.js';
import {shift} from '../server/rules.js';

// Browser + real Express application against test doubles of Mongo models.
// Real database and hosted HTTPS must separately be checked using integration/browser tests.
test('desktop and mobile browser: all 11 screens, judge, filters, refresh, sign out',{timeout:120000},async t=>{
 const password='mock-browser-password-only',passwordHash=await bcrypt.hash(password,4);
 const accounts=[
   {_id:'p1',name:'Student',email:'student@test.local',role:'participant',university:'COMSATS',division:'A',passwordHash},
   {_id:'o1',name:'Ayesha Khan',email:'organizer@test.local',role:'organizer',passwordHash},
   {_id:'a1',name:'Admin',email:'admin@test.local',role:'admin',passwordHash},
   {_id:'j1',name:'Judge',email:'judge@test.local',role:'judge',passwordHash},
   {_id:'o2',name:'Bilal Ahmed',email:'organizer2@test.local',role:'organizer',passwordHash},
 ];
 const clock='2030-06-01T10:00';
 const sample=[['W101','Build with React','Workshop',1200,60,1440],['W102','AI & Machine Learning Lab','Workshop',1200,120,1440],['C201','Capture the Flag','Competition',2000,-120,180],['C202','Code Sprint','Competition',1500,-60,720],['W103','IoT Prototyping','Workshop',900,-1440,-30],['C203','Robotics Challenge','Competition',3000,-2880,-60],['W104','UI/UX Design Studio','Workshop',0,1440,2880],['C204','Startup Pitch Arena','Competition',500,240,2160]];
 const db={_id:'P33',title:'University Technology Festival',firstDate:'2030-06-12',clock,datesLocked:true,version:0,events:sample.map(([code,title,format,fee,o,c],i)=>({code,title,format,fee,capacity:24,description:'Discover and practice technology in this festival event.',opening:shift(clock,o),closing:shift(clock,c),ownerId:i%2?'o2':'o1',published:true}))};
 const sessions=new Map();
 const q=value=>({lean:async()=>structuredClone(value),select:()=>q(value),sort:()=>q(value),then:(resolve,reject)=>Promise.resolve(value).then(resolve,reject)});
 t.mock.method(User,'findOne',filter=>q(accounts.find(u=>u.email===filter.email)||null));
 t.mock.method(User,'findById',id=>q(accounts.find(u=>u._id===id)||null));
 t.mock.method(User,'find',()=>q(accounts));
 t.mock.method(Session,'findOne',filter=>q(sessions.get(filter.tokenHash)||null));
 t.mock.method(Session,'create',async s=>{sessions.set(s.tokenHash,s);return s});
 t.mock.method(Session,'deleteOne',async filter=>{sessions.delete(filter.tokenHash);return {deletedCount:1}});
 t.mock.method(Festival,'findById',()=>q(db));
 const server=makeApp().listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port;
 const executable=process.env.P33_CHROMIUM_EXECUTABLE;
 const errors=[];
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
   const browser=await chromium.launch({headless:true,...(executable?{executablePath:executable,args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process']}:{})});
   t.after(()=>browser.close());
   const context=await browser.newContext({viewport});
   const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
   const heading=async(path,title)=>{
     await page.goto(base+path);await page.getByRole('heading',{name:title,exact:true}).waitFor();
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal page overflow: '+path);
   };
   await heading('/','Home');await page.getByText('Total published events').waitFor();
   if(process.env.P33_SCREENSHOT_DIR)await page.screenshot({path:process.env.P33_SCREENSHOT_DIR+'/home-'+viewport.width+'.png',fullPage:true});
   await heading('/events','Events');
   await page.getByText('8 matching events').waitFor();
   assert.equal(await page.locator('.event-card').count(),6);
   await page.getByRole('button',{name:'Next →'}).click();
   await page.getByText('Page 2 of 2').waitFor();
   await page.getByLabel('Title search').fill('  REACT  ');
   await page.getByText('1 matching event',{exact:true}).waitFor();
   await page.getByLabel('Format',{exact:true}).selectOption('Competition');
   await page.getByText('No matching events',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Clear Filters'}).click();
   await page.getByText('8 matching events').waitFor();
   await heading('/events/W101','Event Details');
   await page.getByText('Organizer',{exact:true}).waitFor();
   await heading('/register','Register');
   for(const [email,path,title,nextPath,nextTitle] of [
     ['student@test.local','/participant','Participant Dashboard','/profile','My Profile'],
     ['organizer@test.local','/organizer','Organizer Dashboard','/manage-events','Manage Events'],
     ['admin@test.local','/admin','Admin Dashboard','/users','Users'],
     ['judge@test.local','/judge','My Account','/judge','My Account']
   ]){
     await heading('/sign-in','Sign In');
     await page.getByLabel('Email',{exact:true}).fill(email);
     await page.getByLabel('Password',{exact:true}).fill(password);
     await page.locator('form').getByRole('button',{name:'Sign In',exact:true}).click();
     await page.getByRole('heading',{name:title,exact:true}).waitFor();
     await heading(nextPath,nextTitle);
     await page.reload();await page.getByRole('heading',{name:nextTitle,exact:true}).waitFor();
     if(process.env.P33_SCREENSHOT_DIR&&nextPath==='/manage-events')await page.screenshot({path:process.env.P33_SCREENSHOT_DIR+'/manage-'+viewport.width+'.png',fullPage:true});
     if(viewport.width<=1000)await page.getByRole('button',{name:'Toggle menu'}).click();
     await page.getByRole('button',{name:'Sign Out'}).click();
     try{await page.getByRole('heading',{name:'Home',exact:true}).waitFor()}catch(err){console.error('Sign-out URL:',page.url(),await page.locator('body').innerText());throw err;}
     await page.goto(base+path);await page.getByRole('heading',{name:'Sign In',exact:true}).waitFor();
   }
   await context.close();await browser.close();
 }
 assert.deepEqual(errors,[]);
});
