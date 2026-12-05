// Existing Alibaba Mail, implicit TLS only. Never log credentials or replies.
export const SMTP_HOSTS=new Set(['smtp.qiye.aliyun.com','smtphk.qiye.aliyun.com','smtp.sg.aliyun.com','smtp.us.aliyun.com','smtp.de.alibabacloud.com']);
export function smtpReady(env) {
  return SMTP_HOSTS.has(env.SMTP_HOST) && String(env.SMTP_PORT)==='465' &&
    env.SMTP_USERNAME===env.INQUIRY_FROM_EMAIL &&
    /^[a-z0-9._+-]+@youmusehats\.com$/i.test(env.SMTP_USERNAME||'') &&
    typeof env.SMTP_PASSWORD==='string' && env.SMTP_PASSWORD.length>0 &&
    !/[\r\n\0]/.test(env.SMTP_PASSWORD) && Boolean(env.INQUIRY_RECEIPTS);
}
function base64(text) {return btoa(Array.from(new TextEncoder().encode(text),b=>String.fromCharCode(b)).join(''));}
export async function sendSmtp(env,{reference,replyTo,text},connectSocket) {
  if(!smtpReady(env)||!/^[0-9a-f-]{36}$/i.test(reference)||! /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(replyTo))throw new Error('smtp-config');
  const connect=connectSocket||(await import('cloudflare:sockets')).connect;
  const socket=connect({hostname:env.SMTP_HOST,port:465},{secureTransport:'on'});
  let timer,uncertain=false;
  const operation=async()=>{
    const reader=socket.readable.getReader(),writer=socket.writable.getWriter();
    const decoder=new TextDecoder(),encoder=new TextEncoder();let buffer='';
    async function line(){
      while(!buffer.includes('\r\n')){
        const part=await reader.read();if(part.done)throw new Error('smtp-closed');
        buffer+=decoder.decode(part.value,{stream:true});if(buffer.length>32768)throw new Error('smtp-response');
      }
      const i=buffer.indexOf('\r\n'),value=buffer.slice(0,i);buffer=buffer.slice(i+2);return value;
    }
    async function expect(code){
      for(let count=0;count<100;count++){
        const value=await line();
        if(!/^\d{3}[ -]/.test(value)||Number(value.slice(0,3))!==code)throw new Error('smtp-rejected');
        if(value[3]===' ')return;
      }
      throw new Error('smtp-response');
    }
    async function command(value,code){await writer.write(encoder.encode(value+'\r\n'));await expect(code);}
    await socket.opened;await expect(220);await command('EHLO youmusehats.com',250);
    await command('AUTH LOGIN',334);await command(base64(env.SMTP_USERNAME),334);await command(base64(env.SMTP_PASSWORD),235);
    await command('MAIL FROM:<'+env.INQUIRY_FROM_EMAIL+'>',250);await command('RCPT TO:<info@youmusehats.com>',250);await command('DATA',354);
    const body=base64(text).match(/.{1,76}/g)?.join('\r\n')||'';
    const message=['From: YOUMUSE Website <'+env.INQUIRY_FROM_EMAIL+'>','To: info@youmusehats.com','Reply-To: '+replyTo,
      'Subject: YOUMUSE website inquiry '+reference,'Message-ID: <'+reference+'@youmusehats.com>','Date: '+new Date().toUTCString(),
      'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',body,''].join('\r\n');
    // A lost response after DATA may still mean accepted mail. Never auto-resend.
    uncertain=true;await writer.write(encoder.encode(message+'.\r\n'));await expect(250);return {id:reference};
  };
  try{return await Promise.race([operation(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('smtp-timeout')),12000);})]);}
  catch {const error=new Error('SMTP submission could not be confirmed.');error.uncertain=uncertain;throw error;}
  finally {clearTimeout(timer);try{await socket.close();}catch{/* no sensitive diagnostics */}}
}
