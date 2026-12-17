import 'dotenv/config';
import mongoose from 'mongoose';
import {seed} from './seed.js';
import {makeApp} from './app.js';
try{
  if(!process.env.MONGO_URI)throw new Error('MONGO_URI is missing. Copy .env.example to .env and configure MongoDB.');
  await mongoose.connect(process.env.MONGO_URI,{serverSelectionTimeoutMS:15000});
  await seed();
  makeApp().listen(process.env.PORT||5000,'0.0.0.0',()=>console.log('P33 Festival server running on port '+(process.env.PORT||5000)));
}catch(error){console.error('Startup failed:',error.message);process.exit(1);}
