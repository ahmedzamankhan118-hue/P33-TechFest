import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

// Run only on a fresh test deployment/database. This test signs in and reads pages;
// it does not advance the real festival clock or modify events.
test('fresh desktop and mobile browser, public and role screens, refresh and sign-out',{timeout:120000},async t=>{
 const base=process.env.P33_BASE_URL;
 assert.ok(base,'Set P33_BASE_URL to your running app URL.');
 const browser=await chromium.launch({headless:true});
 t.after(()=>browser.close());
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
   const context=await browser.newContext({viewport});
   const page=await context.newPage();
   const errors=[];page.on('pageerror',err=>errors.push(err.message));
   const heading=async(path,title)=>{
     await page.goto(base+path);
     await page.getByRole('heading',{name:title,exact:true}).waitFor();
   };
   await heading('/','Home');await page.getByText('Total published events').waitFor();
   await heading('/events','Events');
   await page.getByText(/matching events/).waitFor();
   assert.equal(await page.locator('.event-card').count(),6);
   await page.getByRole('button',{name:'Next →'}).click();
   await page.waitForFunction(()=>document.body.innerText.includes('Page 2 of'));
   await page.getByRole('button',{name:'Clear Filters'}).click();
   await page.waitForFunction(()=>document.body.innerText.includes('Page 1 of'));
   const all=await page.request.get(base+'/api/events?state=Open');assert.ok(all.ok());
   const open=await all.json();const formats=new Set(open.items.map(e=>e.format));
   assert.ok(formats.has('Workshop')&&formats.has('Competition'),'At least one workshop and competition must be open');
   await heading('/events/W101','Event Details');
   await heading('/register','Register');
   for(const [prefix,path,title,nextPath,nextTitle] of [
     ['ADMIN','/admin','Admin Dashboard','/users','Users'],
     ['ORGANIZER1','/organizer','Organizer Dashboard','/manage-events','Manage Events'],
     ['ORGANIZER2','/organizer','Organizer Dashboard','/manage-events','Manage Events'],
     ['PARTICIPANT','/participant','Participant Dashboard','/entries','My Entries']
   ]){
     assert.ok(process.env[prefix+'_EMAIL']&&process.env[prefix+'_PASSWORD'],'Set '+prefix+' test credentials.');
     await heading('/sign-in','Sign In');
     await page.getByLabel('Email',{exact:true}).fill(process.env[prefix+'_EMAIL']);
     await page.getByLabel('Password',{exact:true}).fill(process.env[prefix+'_PASSWORD']);
     await page.locator('form').getByRole('button',{name:'Sign In',exact:true}).click();
     await page.getByRole('heading',{name:title,exact:true}).waitFor();
     await heading(nextPath,nextTitle);
     await page.reload();await page.getByRole('heading',{name:nextTitle,exact:true}).waitFor();
     if(prefix==='PARTICIPANT'){await heading('/teams','My Teams');await heading('/notices','Notices');}
     if(prefix==='ORGANIZER1')await heading('/organizer/entries/W101','Event Entries — W101');
     if(prefix==='ORGANIZER2')await heading('/organizer/entries/W102','Event Entries — W102');
     if(viewport.width<1000)await page.getByRole('button',{name:'Toggle menu'}).click();
     await page.getByRole('button',{name:'Sign Out'}).click();
     await page.getByRole('heading',{name:'Home',exact:true}).waitFor();
     await page.goto(base+path);await page.getByRole('heading',{name:'Sign In',exact:true}).waitFor();
   }
   assert.deepEqual(errors,[]);
   await context.close();
 }
});
