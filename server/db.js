import mongoose from 'mongoose';
import {need} from './rules.js';
const userSchema=new mongoose.Schema({
  name:{type:String,required:true},email:{type:String,required:true,unique:true},passwordHash:{type:String,required:true,select:false},
  role:{type:String,enum:['admin','organizer','judge','participant'],required:true},
  university:String,division:String
},{timestamps:true});
const sessionSchema=new mongoose.Schema({
  tokenHash:{type:String,required:true,unique:true},userId:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},
  expiresAt:{type:Date,required:true,index:{expires:0}}
});
const eventSchema=new mongoose.Schema({
  code:String,title:String,description:String,format:String,capacity:Number,fee:Number,
  opening:String,closing:String,ownerId:String,published:Boolean
},{_id:false});
const festivalSchema=new mongoose.Schema({
  _id:String,title:String,firstDate:String,clock:String,datesLocked:Boolean,
  version:{type:Number,default:0},events:[eventSchema],
  registration:{type:mongoose.Schema.Types.Mixed}
},{versionKey:false});
export const User=mongoose.model('User',userSchema);
export const Session=mongoose.model('Session',sessionSchema);
export const Festival=mongoose.model('Festival',festivalSchema);
export async function getFestival(){
  const doc=await Festival.findById('P33').lean();
  need(doc,'Festival is not configured.',503); return doc;
}
// Compare-and-swap makes validation + write atomic, including concurrent organizers.
export async function mutateFestival(transform){
  for(let attempt=0;attempt<12;attempt++){
    const old=await getFestival(),next=transform(old);
    if(next===old)return old;
    const result=await Festival.updateOne({_id:'P33',version:old.version},{
      $set:{title:next.title,firstDate:next.firstDate,clock:next.clock,datesLocked:next.datesLocked,events:next.events,...(next.registration!==undefined?{registration:next.registration}:{})},
      $inc:{version:1}
    });
    if(result.modifiedCount===1)return {...next,version:old.version+1};
  }
  need(false,'Another change is in progress; please retry.',409);
}
