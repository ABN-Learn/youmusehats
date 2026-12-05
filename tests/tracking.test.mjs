import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const script=fs.readFileSync(new URL('../assets/js/inquiry-analytics.js',import.meta.url),'utf8');
function fixture({path='/hat-styles/baseball-caps',legacy=false,conflict=false,enabled=true,email=false,search=''}={}) {
  const events={},tags=[],calls=[],scripts=[];
  class Element {
    constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attrs={};this.textContent='';this.listeners={};}
    appendChild(child){this.children.push(child);if(child.tagName==='SCRIPT')scripts.push(child);return child;}
    insertBefore(child){this.children.push(child);}
    setAttribute(k,v){this.attrs[k]=v;} removeAttribute(k){delete this.attrs[k];}
    getAttribute(k){return this.attrs[k]??null;} addEventListener(k,fn){this.listeners[k]=fn;}
  }
  const form=new Element('form');form.id='quoteForm';form.values={name:'Internal QA',email:'qa@example.com',style:'Baseball Caps',quantity:'100',details:'Internal test only',website:''};
  const button=new Element('button');button.closest=()=>null;form.querySelector=selector=>selector==='[type="submit"]'?button:null;form.reportValidity=()=>true;
  const config={measurementId:'G-GTYXBMGHDS',propertyId:'565829690',analyticsEnabled:enabled,emailEnabled:email,turnstileSiteKey:'dummy',facebook:'',instagram:''};
  const document={head:new Element('head'),referrer:'https://example.com/source?email=private@example.com',
    getElementById:()=>({textContent:JSON.stringify(config)}),
    querySelectorAll(selector){if(selector.startsWith('script'))return conflict?[{src:'https://www.googletagmanager.com/gtag/js?id=G-OTHER'}]:legacy?[{src:'https://www.googletagmanager.com/gtag/js?id=G-GTYXBMGHDS'}]:[];if(selector==='#quoteForm,#contact-inquiry,#about-inquiry-form')return email?[form]:[];return [];},
    createElement:tag=>new Element(tag),addEventListener:(name,fn)=>{(events[name]??=[]).push(fn);}};
  const window={dataLayer:tags,gtag:(...args)=>calls.push(args)};
  const sandbox={window,document,location:{hostname:'youmusehats.com',origin:'https://youmusehats.com',pathname:path,search,href:'https://youmusehats.com'+path+search},
    navigator:{},URL,URLSearchParams,Set,WeakSet,Map,Date,crypto,AbortSignal,
    sessionStorage:{getItem:()=>null,setItem:()=>{}},FormData:class{constructor(f){this.values=f.values;}get(k){return this.values[k]??null;}},
    fetch:async()=>{throw new Error('No live network permitted in unit tests');}};
  const context=vm.createContext(sandbox);vm.runInContext(script,context);
  function verify(){window.turnstile={render:(el,options)=>{options.callback('dummy-token');return 1;},reset:()=>{}};scripts.find(s=>s.src?.includes('turnstile')).listeners.load();}
  function submit(){const event={target:form,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;}};return events.submit[0](event);}
  return {sandbox,context,calls,events,scripts,form,button,verify,submit,rerun:()=>vm.runInContext(script,context)};
}
test('inner page has one manual page_view and one loader even when script is evaluated twice',()=>{
  const f=fixture();f.rerun();assert.equal(f.calls.filter(x=>x[0]==='event'&&x[1]==='page_view').length,1);
  assert.equal(f.scripts.filter(x=>x.src?.includes('gtag/js')).length,1);
  const config=f.calls.find(x=>x[0]==='config');assert.equal(config[2].send_page_view,false);
  assert.equal(config[2].page_referrer,'https://example.com/');
});
test('legacy homepage does not gain a second loader, config or page_view',()=>{
  const f=fixture({path:'/',legacy:true});assert.equal(f.calls.length,0);assert.equal(f.scripts.length,0);
});
test('product view uses an ecommerce item ID without contact data or query strings',()=>{
  const f=fixture({path:'/products/baseball-caps/classic-cap',search:'?email=qa@example.com'});
  const event=f.calls.find(x=>x[1]==='view_item');assert.equal(event[2].items[0].item_id,'classic-cap');
  assert.ok(!JSON.stringify(f.calls).includes('qa@example.com'));assert.ok(!JSON.stringify(f.calls).includes('?email'));
});
test('test traffic, disabled analytics and conflicting property never send new tracking',()=>{
  for(const options of [{search:'?ym_test=1'},{enabled:false},{conflict:true}])assert.equal(fixture(options).calls.length,0);
});
test('Email, WhatsApp and quote clicks remain distinct and never generate a lead',()=>{
  const f=fixture();
  for(const href of ['mailto:info@youmusehats.com?body=private@example.com','https://wa.me/8618316659831?text=private']) {
    const el={getAttribute:k=>k==='href'?href:'',closest:()=>null,textContent:''};f.events.click[0]({target:{closest:()=>el}});
  }
  const quote={getAttribute:k=>k==='onclick'?'openQuote()':'',closest:()=>null,textContent:'Get a Quote'};f.events.click[0]({target:{closest:()=>quote}});
  assert.deepEqual(f.calls.filter(x=>x[0]==='event').map(x=>x[1]),['page_view','email_click','whatsapp_click','quote_click']);
  assert.ok(!JSON.stringify(f.calls).includes('private'));
});
test('mail disabled preserves existing submit behavior and does not expose success events',()=>{
  const f=fixture();assert.equal(f.events.submit,undefined);assert.ok(!f.calls.some(x=>x[1]==='generate_lead'));
});
test('failed submission keeps fields and allows retry without emitting generate_lead',async()=>{
  const f=fixture({email:true});f.verify();const original={...f.form.values};
  f.sandbox.fetch=async()=>Response.json({error:'Failed'},{status:503});await f.submit();
  assert.deepEqual(f.form.values,original);assert.equal(f.button.disabled,false);
  assert.ok(f.form.children.some(x=>x.dataset.state==='error'&&x.textContent.includes('could not confirm')));
  assert.ok(!f.calls.some(x=>x[1]==='generate_lead'));
});
test('pending and accepted submissions cannot send duplicates; lead only follows server receipt',async()=>{
  const f=fixture({email:true});f.verify();let sent=0,resolve;
  f.sandbox.fetch=async(url,options)=>{sent++;return new Promise(r=>{resolve=()=>r(Response.json({accepted:true,reference:JSON.parse(options.body).requestId},{status:202}));});};
  const pending=f.submit();await f.submit();assert.equal(sent,1);assert.ok(!f.calls.some(x=>x[1]==='generate_lead'));
  resolve();await pending;await f.submit();assert.equal(sent,1);assert.equal(f.calls.filter(x=>x[1]==='generate_lead').length,1);
  assert.equal(f.button.disabled,true);assert.equal(f.button.textContent,'Inquiry Submitted');
  assert.ok(!JSON.stringify(f.calls).includes('qa@example.com'));
});
