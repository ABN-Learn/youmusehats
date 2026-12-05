import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/_middleware.js';
test('all five public page types receive shared behavior without secret values',async(t)=>{
  const injected=[];
  const previous = globalThis.HTMLRewriter;
  t.after(()=>{if(previous === undefined)delete globalThis.HTMLRewriter;else globalThis.HTMLRewriter=previous;});
  globalThis.HTMLRewriter=class{
    on(selector,handler){assert.equal(selector,'head');handler.element({prepend:(html)=>assert.ok(html.includes('traffic-control.js')),append:(html)=>injected.push(html)});return this;}
    transform(response){return response;}
  };
  for(const path of ['/','/hat-styles/baseball-caps','/products/baseball-caps/classic-cap','/articles/custom-hat-moq-small-orders','/contact']){
    await onRequest({request:new Request('https://youmusehats.com'+path),env:{RESEND_API_KEY:'not-to-be-exposed'},
      next:async()=>new Response('<html><head></head><body>original content</body></html>',{headers:{'Content-Type':'text/html'}})});
  }
  assert.equal(injected.length,5);assert.ok(injected.every(x=>x.includes('inquiry-analytics.js')));
  assert.ok(injected.every(x=>!x.includes('not-to-be-exposed')));
});
test('editor/API/error/non-HTML responses remain unchanged',async()=>{
  for(const [path,status,type] of [['/admin',200,'text/html'],['/admin-preview/',200,'text/html'],['/api/editor/articles',200,'text/html'],['/templates/product-detail.html',200,'text/html'],['/missing',404,'text/html'],['/assets/a.js',200,'text/javascript']]){
    const original=new Response('original',{status,headers:{'Content-Type':type}});
    assert.equal(await onRequest({request:new Request('https://youmusehats.com'+path),env:{},next:async()=>original}),original);
  }
});
