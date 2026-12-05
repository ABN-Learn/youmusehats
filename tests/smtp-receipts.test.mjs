import test from 'node:test';
import assert from 'node:assert/strict';
import {submitSmtp} from '../functions/api/inquiries.js';
const payload={reference:'fd4ce112-5d85-4c85-a392-2a2b3b80cd36',fingerprint:'salted-hash',replyTo:'buyer@example.com',text:'private customer details'};
function database(){
  const rows=new Map();return {rows,prepare(sql){return {bind(...args){return {async run(){
    if(sql.startsWith('INSERT')){if(rows.has(args[0]))return {meta:{changes:0}};rows.set(args[0],{fingerprint:args[1],state:args[2]});}
    else if(sql.startsWith('UPDATE'))rows.get(args[1]).state=args[0];
    else if(sql.startsWith('DELETE'))rows.delete(args[0]);
    else throw new Error('unexpected SQL');return {meta:{changes:1}};
  }}}}}};
}
test('atomic SMTP claim permits only one concurrent send, success follows acceptance',async()=>{
  const db=database();let calls=0,finish;
  const send=async()=>{calls++;await new Promise(r=>{finish=r;});};
  const pending=submitSmtp({INQUIRY_RECEIPTS:db},payload,send);
  await Promise.resolve();await Promise.resolve();
  const second=await submitSmtp({INQUIRY_RECEIPTS:db},payload,send);assert.equal(second.status,409);
  assert.equal(calls,1);finish();const result=await pending;assert.equal(result.status,202);
  assert.equal(db.rows.get(payload.reference).state,'accepted');
  assert.ok(!JSON.stringify([...db.rows]).includes('buyer@example.com'));
});
test('failure before DATA releases claim for safe same-reference retry',async()=>{
  const db=database();const r=await submitSmtp({INQUIRY_RECEIPTS:db},payload,async()=>{throw new Error('auth rejected');});
  assert.equal(r.status,502);assert.equal(db.rows.size,0);
  assert.equal((await submitSmtp({INQUIRY_RECEIPTS:db},payload,async()=>{})).status,202);
});
test('ambiguous SMTP delivery retains claim and never produces success',async()=>{
  const db=database();const r=await submitSmtp({INQUIRY_RECEIPTS:db},payload,async()=>{const e=new Error('private');e.uncertain=true;throw e;});
  assert.equal(r.status,503);assert.notEqual((await r.json()).accepted,true);assert.equal(db.rows.get(payload.reference).state,'uncertain');
  let sent=false;assert.equal((await submitSmtp({INQUIRY_RECEIPTS:db},payload,async()=>{sent=true;})).status,409);assert.equal(sent,false);
});
