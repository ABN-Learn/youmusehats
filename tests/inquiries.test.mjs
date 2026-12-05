import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/inquiries.js';
import {publicSettings} from '../functions/_inquiries/config.js';
const id='fd4ce112-5d85-4c85-a392-2a2b3b80cd36';
function setup() {
  const store=new Map(),calls=[];
  const env={INQUIRY_EMAIL_ENABLED:'true',RESEND_API_KEY:'test-not-a-secret',
    INQUIRY_FROM_EMAIL:'website@youmusehats.com',TURNSTILE_SECRET_KEY:'test-secret',TURNSTILE_SITE_KEY:'test-site-key',
    INQUIRY_GUARD:{async get(key,type){const v=store.get(key);return type==='json'&&v?JSON.parse(v):v??null;},async put(k,v){store.set(k,v);}}};
  const payload={requestId:id,turnstileToken:'test-token',name:'Internal QA',email:'qa@example.com',
    details:'Internal automated test. No email is transmitted.',sourcePath:'/contact',website:'',attribution:{utm_source:'qa'}};
  function request(input=payload,extra={}) {return new Request('https://youmusehats.com/api/inquiries',{
    method:'POST',headers:{Origin:'https://youmusehats.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1',...extra},body:JSON.stringify(input)});}
  function mockFetch(mode='ok') {
    return async(url,options)=>{
      calls.push({url,options});
      if(url.includes('siteverify'))return Response.json({success:mode!=='verification',hostname:'youmusehats.com',action:'inquiry'});
      if(mode==='throw')throw new Error('private upstream response must not leak');
      if(mode==='mail-error')return Response.json({private:'upstream secret'}, {status:500});
      return Response.json(mode==='missing-id'?{}:{id:'provider-receipt'});
    };
  }
  return {env,payload,request,store,calls,mockFetch};
}
test('defaults preserve existing ID, sending disabled and unknown social accounts empty',()=>{
  const settings=publicSettings({});
  assert.equal(settings.measurementId,'G-GTYXBMGHDS');assert.equal(settings.propertyId,'565829690');
  assert.equal(settings.analyticsEnabled,true);assert.equal(settings.analyticsVerified,false);
  assert.equal(settings.emailEnabled,false);assert.equal(settings.facebook,'');assert.equal(settings.instagram,'');
  assert.equal(publicSettings({GA4_DISABLE:'true'}).analyticsEnabled,false);
});
test('platform homepage and lookalike social domains are never accepted',()=>{
  assert.equal(publicSettings({YOUMUSE_FACEBOOK_URL:'https://www.facebook.com/'}).facebook,'');
  assert.equal(publicSettings({YOUMUSE_INSTAGRAM_URL:'https://instagram.com.evil.test/youmuse'}).instagram,'');
  assert.equal(publicSettings({YOUMUSE_FACEBOOK_URL:'https://www.facebook.com/confirmed-business'}).facebook,'https://www.facebook.com/confirmed-business');
});
test('unconfigured endpoint rejects before making external calls',async()=>{
  const s=setup();const r=await onRequest({request:s.request(),env:{}});assert.equal(r.status,503);
});
for (const [label,change,status] of [
  ['malformed email',{email:'x\r\nBCC:bad@example.com'},400],['oversize details',{details:'x'.repeat(4001)},400],
  ['honeypot',{website:'spam'},400],['bad request ID',{requestId:'123'},400],['PII URL',{sourcePath:'/contact?email=qa@example.com'},400],
  ['missing details',{details:''},400],['wrong field type',{company:{}},400],
])test(label+' is rejected without any send',async()=>{
  const s=setup();const r=await onRequest({request:s.request({...s.payload,...change}),env:s.env});assert.equal(r.status,status);assert.equal(s.calls.length,0);
});
test('cross origin and unsupported methods/content rejected',async()=>{
  const s=setup();assert.equal((await onRequest({request:s.request(s.payload,{Origin:'https://other.test'}),env:s.env})).status,403);
  assert.equal((await onRequest({request:new Request('https://youmusehats.com/api/inquiries'),env:s.env})).status,405);
  assert.equal((await onRequest({request:s.request(s.payload,{'Content-Type':'text/plain'}),env:s.env})).status,415);
});
test('malformed JSON, oversized body and unknown client IP fail closed',async()=>{
  const s=setup();const req=s.request();
  assert.equal((await onRequest({request:new Request(req.url,{method:'POST',headers:req.headers,body:'{broken'}),env:s.env})).status,400);
  assert.equal((await onRequest({request:new Request(req.url,{method:'POST',headers:req.headers,body:JSON.stringify({...s.payload,details:'x'.repeat(16000)})}),env:s.env})).status,413);
  req.headers.delete('CF-Connecting-IP');assert.equal((await onRequest({request:req,env:s.env})).status,503);
});
for(const mode of ['verification','mail-error','throw','missing-id'])test(mode+' cannot produce a success receipt',async(t)=>{
  const s=setup();t.mock.method(globalThis,'fetch',s.mockFetch(mode));
  const r=await onRequest({request:s.request(),env:s.env}),body=await r.json();
  assert.ok(r.status>=400);assert.notEqual(body.accepted,true);assert.ok(!JSON.stringify(body).includes('private'));
  assert.ok(!s.store.has('inquiry:'+id));
});
test('accepted delivery uses fixed recipient, reply-to, idempotency and PII-free stored metadata',async(t)=>{
  const s=setup();t.mock.method(globalThis,'fetch',s.mockFetch());
  const r=await onRequest({request:s.request({...s.payload,to:'attacker@example.com'}),env:s.env});
  assert.equal(r.status,202);assert.deepEqual(await r.json(),{accepted:true,reference:id});
  const mail=JSON.parse(s.calls[1].options.body);
  assert.deepEqual(mail.to,['info@youmusehats.com']);assert.equal(mail.reply_to,s.payload.email);
  assert.equal(s.calls[1].options.headers['Idempotency-Key'],'youmuse-inquiry/'+id);
  assert.ok(!JSON.stringify([...s.store]).includes(s.payload.email));assert.ok(!JSON.stringify([...s.store]).includes('192.0.2.1'));
  const again=await onRequest({request:s.request(),env:s.env});assert.equal(again.status,200);assert.equal(s.calls.length,2);
  const changed=await onRequest({request:s.request({...s.payload,details:'Different inquiry'}),env:s.env});assert.equal(changed.status,409);
});
test('soft rate limit rejects excess requests before verification/send',async(t)=>{
  const s=setup();t.mock.method(globalThis,'fetch',s.mockFetch('verification'));
  for(let i=0;i<5;i++)await onRequest({request:s.request({...s.payload,requestId:crypto.randomUUID()}),env:s.env});
  const r=await onRequest({request:s.request({...s.payload,requestId:crypto.randomUUID()}),env:s.env});
  assert.equal(r.status,429);assert.equal(s.calls.length,5);
});
