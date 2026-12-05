import test from 'node:test';
import assert from 'node:assert/strict';
import {sendSmtp,smtpReady} from '../functions/_inquiries/smtp.js';
const env={SMTP_HOST:'smtp.qiye.aliyun.com',SMTP_PORT:'465',SMTP_USERNAME:'info@youmusehats.com',
  INQUIRY_FROM_EMAIL:'info@youmusehats.com',SMTP_PASSWORD:'unit-test-only',INQUIRY_RECEIPTS:{}};
const mail={reference:'fd4ce112-5d85-4c85-a392-2a2b3b80cd36',replyTo:'buyer@example.com',text:'客户 test\n.line'};
function server(mode='ok'){
  let controller;const writes=[],encoder=new TextEncoder();let count=0;
  const readable=new ReadableStream({start(c){controller=c;c.enqueue(encoder.encode('220 ready\r\n'));}});
  const replies=['250-first\r\n250 AUTH LOGIN\r\n','334 username\r\n','334 password\r\n',mode==='auth'?'535 private error\r\n':'235 ready\r\n','250 ok\r\n','250 ok\r\n','354 data\r\n','250 queued\r\n'];
  const writable=new WritableStream({write(value){writes.push(new TextDecoder().decode(value));if(mode==='ambiguous'&&count===7){controller.close();return;}controller.enqueue(encoder.encode(replies[count++]));}});
  return {writes,connect(address,options){assert.equal(address.port,465);assert.equal(options.secureTransport,'on');return {readable,writable,opened:Promise.resolve(),close:async()=>{}};}};
}
test('SMTP readiness requires approved host, TLS port, matching sender and atomic receipts',()=>{
  assert.equal(smtpReady(env),true);
  for(const change of [{SMTP_HOST:'attacker.test'},{SMTP_PORT:'25'},{SMTP_USERNAME:'other@youmusehats.com'},{SMTP_PASSWORD:''},{INQUIRY_RECEIPTS:null}])assert.equal(smtpReady({...env,...change}),false);
});
test('SMTP only accepts after final DATA 250; fixed recipient and UTF-8 body',async()=>{
  const s=server();assert.deepEqual(await sendSmtp(env,mail,s.connect),{id:mail.reference});
  assert.ok(s.writes.includes('RCPT TO:<info@youmusehats.com>\r\n'));
  const body=s.writes.at(-1);assert.ok(body.includes('Reply-To: buyer@example.com\r\n'));
  const encoded=body.split('\r\n\r\n')[1].replace(/\r\n/g,'').replace(/\.$/,'');
  assert.equal(Buffer.from(encoded,'base64').toString('utf8'),mail.text);
});
test('SMTP authentication failure is safe to retry without leaking server reply',async()=>{
  const s=server('auth');await assert.rejects(sendSmtp(env,mail,s.connect),e=>e.uncertain===false&&!e.message.includes('private'));
  assert.ok(!s.writes.some(x=>x.startsWith('DATA')));
});
test('SMTP lost response after DATA is ambiguous and must not be auto-resubmitted',async()=>{
  const s=server('ambiguous');await assert.rejects(sendSmtp(env,mail,s.connect),e=>e.uncertain===true);
});
test('SMTP rejects header injection before connecting',async()=>{
  await assert.rejects(sendSmtp(env,{...mail,replyTo:'x@example.com\r\nBcc: x@example.com'},()=>{throw new Error('must not connect');}),/smtp-config/);
});
