import { publicSettings, PRODUCTION_ORIGIN } from '../_inquiries/config.js';
import {sendSmtp} from '../_inquiries/smtp.js';

const LIMIT = 16000;
const FIELD_LIMITS = {name:100, email:254, company:150, country:100, phone:60,
  style:150, quantity:100, color:100, delivery:100, details:4000, sourcePath:250};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json = (data, status = 200) => Response.json(data, {status, headers:{
  'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff',
}});
async function digest(value) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function readBody(request) {
  if (Number(request.headers.get('content-length') || 0) > LIMIT) throw new Error('size');
  const reader = request.body?.getReader();
  if (!reader) throw new Error('json');
  let size = 0, chunks = [];
  while (true) {
    const {value,done} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > LIMIT) { await reader.cancel(); throw new Error('size'); }
    chunks.push(value);
  }
  const body = new Uint8Array(size); let index=0;
  for (const chunk of chunks) {body.set(chunk,index); index+=chunk.byteLength;}
  return JSON.parse(new TextDecoder().decode(body));
}
export async function onRequest({request, env}) {
  if (request.method !== 'POST') return json({error:'Method not allowed.'},405);
  if (request.headers.get('Origin') !== PRODUCTION_ORIGIN ||
      new URL(request.url).origin !== PRODUCTION_ORIGIN) return json({error:'Invalid request origin.'},403);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return json({error:'Use JSON.'},415);
  // Fail closed: configuring a recipient alone never enables sending.
  if (!publicSettings(env).emailEnabled) return json({error:'Email form is unavailable. Please use WhatsApp or email info@youmusehats.com.'},503);
  try {
    const input = await readBody(request);
    if (!input || Array.isArray(input) || typeof input !== 'object') return json({error:'Invalid inquiry.'},400);
    if (!UUID.test(input.requestId || '') || typeof input.turnstileToken !== 'string' ||
        input.turnstileToken.length > 2048 || !input.turnstileToken || input.website) return json({error:'Please check your inquiry and verification.'},400);
    const fields = {};
    for (const [key,max] of Object.entries(FIELD_LIMITS)) {
      const value=input[key] ?? '';
      if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) return json({error:'One or more fields are invalid or too long.'},400);
      fields[key]=value.trim();
    }
    if (fields.name.length < 2 || /[\r\n]/.test(fields.name) ||
        !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(fields.email) ||
        fields.details.length < 5 || !/^\/[a-z0-9/_-]*(?:\.html)?$/i.test(fields.sourcePath)) return json({error:'Please provide your name, valid email and project details.'},400);
    const attribution = {};
    for (const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term']) {
      const value=input.attribution?.[key];
      if (typeof value === 'string' && /^[a-z0-9 _.-]{1,80}$/i.test(value)) attribution[key]=value;
    }
    const salt=env.TURNSTILE_SECRET_KEY;
    const fingerprint=await digest(salt+JSON.stringify({fields,attribution}));
    const key='inquiry:'+input.requestId;
    const smtp=env.INQUIRY_TRANSPORT==='aliyun_smtp';
    const cached=smtp ? await env.INQUIRY_RECEIPTS.prepare('SELECT fingerprint,state FROM inquiry_receipts WHERE reference=?').bind(input.requestId).first() : await env.INQUIRY_GUARD.get(key,'json');
    if (cached) {
      if (cached.fingerprint !== fingerprint) return json({error:'This submission changed. Please start a new inquiry.'},409);
      if(smtp && cached.state!=='accepted')return json({error:'This reference is being processed or requires delivery review. Please keep this reference and contact our team.',reference:input.requestId},409);
      return json({accepted:true,reference:input.requestId});
    }
    const ip=request.headers.get('CF-Connecting-IP');
    if (!ip) return json({error:'Request could not be verified. Please use WhatsApp or email.'},503);
    const rateKey='rate:'+await digest(salt+ip+Math.floor(Date.now()/600000));
    const attempts=Number(await env.INQUIRY_GUARD.get(rateKey) || 0);
    if (attempts >= 5) return json({error:'Too many attempts. Please wait before retrying or contact us by email.'},429);
    // KV is eventually consistent. This is a soft rate limit, complemented by
    // Turnstile and provider-side idempotency, not an atomic global quota.
    await env.INQUIRY_GUARD.put(rateKey,String(attempts+1),{expirationTtl:600});
    const validation=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
      method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),
      body:JSON.stringify({secret:env.TURNSTILE_SECRET_KEY,response:input.turnstileToken,remoteip:ip,idempotency_key:input.requestId}),
    });
    if (!validation.ok) return json({error:'Verification is unavailable. Please try again.'},503);
    const verified=await validation.json();
    if (!verified.success || verified.hostname !== 'youmusehats.com' || verified.action !== 'inquiry') return json({error:'Verification expired or failed. Please verify again.'},400);
    const text=['YOUMUSE website inquiry','Reference: '+input.requestId,
      ...Object.entries(fields).map(([k,v])=>k+': '+v),
      'Campaign: '+JSON.stringify(attribution),
      '\nThis is a submitted inquiry, not yet a qualified lead or order.'].join('\n');
    if(smtp)return submitSmtp(env,{reference:input.requestId,fingerprint,replyTo:fields.email,text});
    const result=await fetch('https://api.resend.com/emails',{
      method:'POST',signal:AbortSignal.timeout(15000),headers:{
        Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json',
        'Idempotency-Key':'youmuse-inquiry/'+input.requestId,
      },body:JSON.stringify({from:'YOUMUSE Website <'+env.INQUIRY_FROM_EMAIL+'>',
        to:['info@youmusehats.com'],reply_to:fields.email,
        subject:'YOUMUSE website inquiry '+input.requestId,text}),
    });
    if (!result.ok) return json({error:'Your inquiry could not be confirmed. Please retry or use WhatsApp or email.'},502);
    const mail=await result.json();
    if (typeof mail.id !== 'string' || !mail.id) return json({error:'Delivery could not be confirmed. Please retry with the same reference.'},502);
    // Only non-PII receipt metadata is stored. No form fields or raw IP logs.
    try { await env.INQUIRY_GUARD.put(key,JSON.stringify({fingerprint}),{expirationTtl:86400}); } catch { /* Provider idempotency still protects same-ID retries. */ }
    return json({accepted:true,reference:input.requestId},202);
  } catch (error) {
    if (error.message === 'size') return json({error:'Inquiry is too large.'},413);
    if (error instanceof SyntaxError || error.message === 'json') return json({error:'Invalid inquiry format.'},400);
    // Never expose provider responses, credentials, stack traces or form data.
    return json({error:'Submission could not be confirmed. Please retry or use WhatsApp or email.'},503);
  }
}

// Atomic D1 claim prevents concurrent SMTP submissions of the same reference.
export async function submitSmtp(env,{reference,fingerprint,replyTo,text},send=sendSmtp){
      const claim=await env.INQUIRY_RECEIPTS.prepare('INSERT INTO inquiry_receipts(reference,fingerprint,state,created_at) VALUES(?,?,?,?) ON CONFLICT(reference) DO NOTHING').bind(reference,fingerprint,'sending',Date.now()).run();
      if(claim.meta?.changes!==1)return json({error:'This reference is already being processed. Please keep it and retry later.',reference:reference},409);
      let accepted=false;
      try{
        await send(env,{reference:reference,replyTo:replyTo,text});accepted=true;
        await env.INQUIRY_RECEIPTS.prepare('UPDATE inquiry_receipts SET state=? WHERE reference=?').bind('accepted',reference).run();
        return json({accepted:true,reference:reference},202);
      }catch(error){
        if(accepted||error.uncertain){
          try{await env.INQUIRY_RECEIPTS.prepare('UPDATE inquiry_receipts SET state=? WHERE reference=?').bind('uncertain',reference).run();}catch{/* original sending claim remains; do not resend */}
          return json({error:'Delivery confirmation is pending. Please keep this reference and contact our team before sending again.',reference:reference},503);
        }
        await env.INQUIRY_RECEIPTS.prepare('DELETE FROM inquiry_receipts WHERE reference=? AND state=?').bind(reference,'sending').run();
        return json({error:'Email sending failed before acceptance. Please retry or use your existing contact method.',reference:reference},502);
      }
}
