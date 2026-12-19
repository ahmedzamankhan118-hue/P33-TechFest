import bcrypt from 'bcryptjs';
import {User,Festival} from './db.js';
import {pakistanNow,shift,eventFields,checkPublication,need,minute,day,nonblank} from './rules.js';
export async function seed(){
  await Promise.all([User.init(),Festival.init()]);
  // Optional dedicated participant, supplied only through private environment variables.
  // Idempotent when an existing festival is used.
  const participantEmail=process.env.PARTICIPANT_EMAIL?.trim().toLowerCase(),participantPassword=process.env.PARTICIPANT_PASSWORD;
  if(participantEmail||participantPassword){
    need(participantEmail&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(participantEmail),'PARTICIPANT_EMAIL must be valid.');
    need(participantPassword&&participantPassword.length>=12&&Buffer.byteLength(participantPassword)<=72,'PARTICIPANT_PASSWORD must be 12–72 bytes.');
    need(!['ADMIN_EMAIL','ORGANIZER1_EMAIL','ORGANIZER2_EMAIL'].some(k=>process.env[k]?.trim().toLowerCase()===participantEmail),'Participant email must be distinct.');
    let p=await User.findOne({email:participantEmail});
    if(!p)p=await User.findOneAndUpdate({email:participantEmail},{$setOnInsert:{name:'Festival Test Participant',email:participantEmail,passwordHash:await bcrypt.hash(participantPassword,12),role:'participant',university:'COMSATS',division:'B'}},{upsert:true,returnDocument:'after'});
    need(p.role==='participant','Participant seed email belongs to another role.');
  }
  if(await Festival.exists({_id:'P33'}))return;
  const accounts=[
    ['ADMIN','Festival Administrator','admin'],
    ['ORGANIZER1','Ayesha Khan','organizer'],
    ['ORGANIZER2','Bilal Ahmed','organizer']
  ];
  const credentials=accounts.map(([prefix,name,role])=>{
    const email=process.env[prefix+'_EMAIL']?.trim().toLowerCase(),password=process.env[prefix+'_PASSWORD'];
    need(email&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),prefix+'_EMAIL must be configured.');
    need(password&&password.length>=12&&Buffer.byteLength(password)<=72,prefix+'_PASSWORD must be 12–72 bytes.');
    return {email,password,name,role};
  });
  need(new Set(credentials.map(x=>x.email)).size===3,'Seed emails must be distinct.');
  const users=[];
  for(const {email,password,name,role} of credentials){
    const hash=await bcrypt.hash(password,12);
    const u=await User.findOneAndUpdate({email},{$setOnInsert:{email,passwordHash:hash,name,role}},{upsert:true,returnDocument:'after'});
    need(u.role===role,'Seed account email belongs to another role.');
    users.push(u);
  }
  const clock=minute(process.env.FESTIVAL_CLOCK || pakistanNow(),'Initial festival clock');
  const firstDate=day(process.env.FESTIVAL_FIRST_DATE || shift(clock,10*1440).slice(0,10));
  const title=nonblank(process.env.FESTIVAL_TITLE || 'University Technology Festival','Festival title');
  const demo=process.env.SEED_DEMO!=='false';
  if(demo)need(shift(clock,7*1440)<=firstDate+'T00:00','Seed clock must be at least seven days before the first festival date.');
  const sample=[
    ['W101','Build with React','Workshop',18,1200,-30,1440,'Create interactive interfaces and reusable components.'],
    ['W102','AI & Machine Learning Lab','Workshop',24,1200,120,1440,'Train and evaluate a practical classification model.'],
    ['C201','Capture the Flag','Competition',12,2000,-120,180,'Solve ethical cybersecurity puzzles in teams.'],
    ['C202','Code Sprint','Competition',24,1500,-60,720,'Collaborate to solve algorithmic programming challenges.'],
    ['W103','IoT Prototyping','Workshop',20,900,-1440,-30,'Explore sensors and connected devices.'],
    ['C203','Robotics Challenge','Competition',16,3000,-2880,-60,'Design a robot to solve a course challenge.'],
    ['W104','UI/UX Design Studio','Workshop',24,0,1440,2880,'Learn wireframing and accessible design.'],
    ['C204','Startup Pitch Arena','Competition',10,500,240,2160,'Present your technology business idea to a judging panel.']
  ];
  const events=demo?sample.map(([code,title,format,capacity,fee,open,close,description],i)=>({
    ...eventFields({code,title,format,capacity,fee,opening:shift(clock,open),closing:shift(clock,close),description},firstDate),
    published:true,ownerId:String(users[1+i%2]._id)
  })):[];
  checkPublication(events);
  await Festival.updateOne({_id:'P33'},{$setOnInsert:{title,clock,firstDate,datesLocked:events.length>0,events,version:0}},{upsert:true});
  console.log('Initial P33 festival and test accounts created.'+(demo?' Dates locked by initial published program.':' No events seeded; dates are editable.'));
}
