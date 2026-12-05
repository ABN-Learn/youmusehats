import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync(new URL('../assets/js/traffic-control.js',import.meta.url),'utf8');
function storage(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};}
function load(search='',host='youmusehats.com',local=storage(),session=storage()){
  const window={};vm.runInNewContext(code,{window,location:{search,hostname:host},localStorage:local,sessionStorage:session,URLSearchParams});return window;
}
test('internal exclusion persists across pages and can be reversed explicitly',()=>{
  const local=storage();assert.equal(load('?ym_internal=1',undefined,local)['ga-disable-G-GTYXBMGHDS'],true);
  assert.equal(load('',undefined,local)['ga-disable-G-GTYXBMGHDS'],true);
  assert.equal(load('?ym_internal=0',undefined,local)['ga-disable-G-GTYXBMGHDS'],undefined);
});
test('QA exclusion persists in session; normal visits and other browsers stay unaffected',()=>{
  const session=storage();assert.equal(load('?ym_test=1',undefined,undefined,session).__youmuseTrafficExcluded,'test');
  assert.equal(load('',undefined,undefined,session)['ga-disable-G-GTYXBMGHDS'],true);
  assert.equal(load('?ym_test=0',undefined,undefined,session)['ga-disable-G-GTYXBMGHDS'],undefined);
  assert.equal(load()['ga-disable-G-GTYXBMGHDS'],undefined);
});
test('preview hosts suppress legacy homepage analytics too',()=>{
  assert.equal(load('','preview.youmusehats.pages.dev').__youmuseTrafficExcluded,'preview');
});
