import {readFile} from 'node:fs/promises';
import {database} from '../lib/store.mjs';

const pool=database();
try{
  await pool.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));
  console.log('Private Zero Hour tables ready');
}catch(error){
  console.error('Database setup failed',error.code||error.name);
  process.exitCode=1;
}finally{await pool.end()}
