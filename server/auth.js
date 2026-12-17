import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {User,Session} from './db.js';
import {need,nonblank} from './rules.js';
const cookie='p33session';
const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
const options={httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/'};
export const safeUser=u=>({id:String(u._id),name:u.name,email:u.email,role:u.role,university:u.university||'',division:u.division||''});
export function emailValue(value){
  const email=nonblank(value,'Email',254).toLowerCase();
  need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter a valid email.');return email;
}
export function passwordValue(p){
  need(typeof p==='string'&&p.length>=8&&Buffer.byteLength(p)<=72,'Password must be at least 8 characters and no more than 72 bytes.');
  return p;
}
export async function createUser(input,role){
  const name=nonblank(input.name,'Name'),email=emailValue(input.email),password=passwordValue(input.password);
  const fields={name,email,passwordHash:await bcrypt.hash(password,12),role};
  if(role==='participant'){
    fields.university=nonblank(input.university,'University');
    need(['A','B','C'].includes(input.division),'Academic division must be A, B or C.');
    fields.division=input.division;
  }
  return await User.create(fields);
}
export async function login(req,res,user){
  if(req.cookies[cookie])await Session.deleteOne({tokenHash:hash(req.cookies[cookie])});
  const token=crypto.randomBytes(32).toString('hex');
  await Session.create({tokenHash:hash(token),userId:user._id,expiresAt:new Date(Date.now()+8*3600000)});
  res.cookie(cookie,token,{...options,maxAge:8*3600000});
  res.json({user:safeUser(user)});
}
export async function logout(req,res){
  if(req.cookies[cookie])await Session.deleteOne({tokenHash:hash(req.cookies[cookie])});
  res.clearCookie(cookie,options).json({ok:true});
}
export async function authenticate(req,_res,next){
  const token=req.cookies[cookie];
  if(typeof token==='string'&&/^[a-f0-9]{64}$/.test(token)){
    const session=await Session.findOne({tokenHash:hash(token),expiresAt:{$gt:new Date()}}).lean();
    if(session)req.user=await User.findById(session.userId);
  }
  next();
}
export const requireRole=(...roles)=>(req,_res,next)=>{
  need(req.user,'Please sign in first.',401);
  need(!roles.length||roles.includes(req.user.role),'You are not authorized to perform this action.',403);
  next();
};
export async function signIn(req,res){
  const email=emailValue(req.body.email),password=req.body.password;
  need(typeof password==='string'&&Buffer.byteLength(password)<=72,'Invalid email or password.',401);
  const user=await User.findOne({email}).select('+passwordHash');
  need(user&&await bcrypt.compare(password,user.passwordHash),'Invalid email or password.',401);
  await login(req,res,user);
}
