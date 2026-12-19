import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {User,getFestival,mutateFestival} from './db.js';
import {authenticate,requireRole,signIn,logout,login,safeUser,createUser,emailValue} from './auth.js';
import {need,nonblank,state,counts,catalog,deadlines,finalDate,changeEvent,changeSettings,ROLES} from './rules.js';
import {changeRegistration,advanceRegistrationClock,eventRegistration,participantRegistration,organizerRegistration} from './registration.js';
const root=path.dirname(fileURLToPath(new URL('../index.html',import.meta.url)));
const publicFestival=d=>({title:d.title,firstDate:d.firstDate,lastDate:finalDate(d.firstDate),clock:d.clock,datesLocked:d.datesLocked,profileId:'P33'});
const withState=(e,d,actor)=>({...e,state:state(e,d.clock),...eventRegistration(d,e,actor)});
async function addOrganizer(e){
  const user=await User.findById(e.ownerId).select('name').lean();
  return {...e,organizerName:user?.name||'Unknown organizer'};
}
export function makeApp(){
  const app=express();
  app.disable('x-powered-by');
  app.set('trust proxy',1);
  app.use(helmet({contentSecurityPolicy:{directives:{'upgrade-insecure-requests':null}}}));
  app.use(express.json({limit:'32kb'}));
  app.use(cookieParser());
  app.use('/api',(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.get('origin')){
      let host;
      try{host=new URL(req.get('origin')).host;}catch{}
      need(host===req.get('host'),'Cross-origin action rejected.',403);
    }
    next();
  });
  app.use('/api',authenticate);
  app.get('/api/health',async(_req,res)=>{await getFestival();res.json({ok:true});});
  app.get('/api/me',(req,res)=>res.json({user:req.user?safeUser(req.user):null}));
  app.post('/api/sign-in',signIn);
  app.post('/api/sign-out',logout);
  app.post('/api/register',async(req,res)=>{
    need(req.body.role===undefined||req.body.role==='participant','Public registration creates participants only.',403);
    await login(req,res,await createUser(req.body,'participant'));
  });
  app.get('/api/home',async(req,res)=>{
    const d=await getFestival();
    res.json({festival:publicFestival(d),publishedCount:d.events.filter(e=>e.published).length,deadlines:deadlines(d.events,d.clock).map(e=>withState(e,d,req.user?safeUser(req.user):null))});
  });
  app.get('/api/events',async(req,res)=>{
    const d=await getFestival(),result=catalog(d.events,d.clock,req.query);res.json({...result,items:result.items.map(e=>withState(e,d,req.user?safeUser(req.user):null)),festival:publicFestival(d)});
  });
  app.get('/api/events/:code',async(req,res)=>{
    const d=await getFestival(),e=d.events.find(x=>x.code===req.params.code);
    need(e&&(e.published||req.user?.role==='admin'||String(req.user?._id)===e.ownerId),'Event not found.',404);
    res.json({event:await addOrganizer(withState(e,d,req.user?safeUser(req.user):null)),festival:publicFestival(d)});
  });
  app.get('/api/participant',requireRole('participant'),async(req,res)=>{
    const d=await getFestival();
    res.json({festival:publicFestival(d),user:safeUser(req.user),registration:participantRegistration(d,safeUser(req.user)),events:d.events.filter(e=>state(e,d.clock)==='Open').map(e=>withState(e,d,safeUser(req.user)))});
  });
  app.get('/api/registration',requireRole('participant'),async(req,res)=>{
    const d=await getFestival(),actor=safeUser(req.user);
    res.json({...participantRegistration(d,actor),festival:publicFestival(d),events:d.events.filter(e=>e.published).map(e=>withState(e,d,actor))});
  });
  app.post('/api/registration/:action',requireRole('participant','organizer'),async(req,res)=>{
    const actor=safeUser(req.user),action=req.params.action,body=req.body;
    need(body&&typeof body==='object'&&!Array.isArray(body),'Invalid request.');
    need(actor.role==='participant'||action==='withdraw','Only participants may perform this action.',403);
    let target;
    if(action==='invite'){
      const user=await User.findOne({email:emailValue(body.email)}).lean();
      if(user)target=safeUser(user);
    }
    const d=await mutateFestival(old=>changeRegistration(old,actor,action,body,target));
    res.json(actor.role==='participant'?participantRegistration(d,actor):{ok:true});
  });
  app.get('/api/organizer/entries/:code',requireRole('organizer'),async(req,res)=>{
    const d=await getFestival(),e=d.events.find(x=>x.code===req.params.code);
    need(e,'Event not found.',404);
    const registration=organizerRegistration(d,e,safeUser(req.user));
    res.json({festival:publicFestival(d),event:withState(e,d),...registration});
  });
  app.get('/api/profile',requireRole('participant'),(req,res)=>res.json({user:safeUser(req.user)}));
  app.patch('/api/profile',requireRole('participant'),async(req,res)=>{
    need(Object.keys(req.body).every(k=>['name','university'].includes(k)),'Only name and university may be changed.',403);
    const user=await User.findByIdAndUpdate(req.user._id,{$set:{name:nonblank(req.body.name,'Name'),university:nonblank(req.body.university,'University')}},{returnDocument:'after'});
    res.json({user:safeUser(user)});
  });
  app.get('/api/organizer',requireRole('organizer'),async(req,res)=>{
    const d=await getFestival(),owned=d.events.filter(e=>e.ownerId===String(req.user._id));
    const q=typeof req.query.search==='string'?req.query.search.trim().toLowerCase():'';
    res.json({festival:publicFestival(d),counts:counts(owned,d.clock),events:owned.filter(e=>e.title.toLowerCase().includes(q)||e.code.toLowerCase().includes(q)).map(e=>withState(e,d))});
  });
  const change=action=>async(req,res)=>{
    const doc=await mutateFestival(d=>changeEvent(d,{action,code:req.params.code,body:req.body,ownerId:String(req.user._id)}));
    res.json({festival:publicFestival(doc),events:doc.events.filter(e=>e.ownerId===String(req.user._id)).map(e=>withState(e,doc))});
  };
  app.post('/api/organizer/events',requireRole('organizer'),change('create'));
  app.patch('/api/organizer/events/:code',requireRole('organizer'),change('edit'));
  app.post('/api/organizer/events/:code/publish',requireRole('organizer'),change('publish'));
  app.post('/api/organizer/events/:code/unpublish',requireRole('organizer'),change('unpublish'));
  app.get('/api/admin',requireRole('admin'),async(_req,res)=>{
    const d=await getFestival(),users=await User.find().select('role').lean();
    res.json({festival:publicFestival(d),counts:counts(d.events,d.clock),accountCounts:Object.fromEntries(ROLES.map(r=>[r,users.filter(u=>u.role===r).length])),events:await Promise.all(d.events.map(e=>addOrganizer(withState(e,d))))});
  });
  app.patch('/api/admin/settings',requireRole('admin'),async(req,res)=>{
    const d=await mutateFestival(old=>changeSettings(old,req.body));res.json({festival:publicFestival(d)});
  });
  app.post('/api/admin/clock',requireRole('admin'),async(req,res)=>{
    const d=await mutateFestival(old=>advanceRegistrationClock(old,req.body.clock));res.json({festival:publicFestival(d)});
  });
  app.get('/api/admin/users',requireRole('admin'),async(req,res)=>{
    const q=typeof req.query.search==='string'?req.query.search.trim().toLowerCase():'',role=req.query.role;
    const users=await User.find().sort({name:1,email:1}).lean();
    const filtered=users.filter(u=>(u.name.toLowerCase().includes(q)||u.email.includes(q))&&(!role||u.role===role));
    res.json({users:filtered.map(safeUser)});
  });
  app.post('/api/admin/users',requireRole('admin'),async(req,res)=>{
    need(['organizer','judge'].includes(req.body.role),'Administrators can create organizer or judge accounts only.');
    res.status(201).json({user:safeUser(await createUser(req.body,req.body.role))});
  });
  app.use('/api',(_req,res)=>res.status(404).json({error:'API route not found.'}));
  app.use(express.static(path.join(root,'dist')));
  app.get('/{*path}',(_req,res)=>res.sendFile(path.join(root,'dist','index.html')));
  app.use((err,_req,res,_next)=>{
    if(err.code===11000)return res.status(409).json({error:'Email already exists.'});
    const status=err.status||500;
    if(status>=500)console.error(err);
    res.status(status).json({error:status>=500?'Server error. Please try again.':err.message});
  });
  return app;
}
