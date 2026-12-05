(function(){
  'use strict';
  if(window.__youmuseTrafficControl)return;window.__youmuseTrafficControl=true;
  const query=new URLSearchParams(location.search);
  let internal=query.get('ym_internal')==='1',test=query.get('ym_test')==='1';
  try{
    if(query.get('ym_internal')==='1')localStorage.setItem('ym-internal','1');
    if(query.get('ym_internal')==='0')localStorage.removeItem('ym-internal');
    internal=internal||localStorage.getItem('ym-internal')==='1';
  }catch{/* current-page opt-out still works */}
  try{
    if(query.get('ym_test')==='1')sessionStorage.setItem('ym-test','1');
    if(query.get('ym_test')==='0')sessionStorage.removeItem('ym-test');
    test=test||sessionStorage.getItem('ym-test')==='1';
  }catch{/* current-page opt-out still works */}
  if(location.hostname!=='youmusehats.com'||internal||test){
    // Runs synchronously BEFORE the retained homepage tag.
    window['ga-disable-G-GTYXBMGHDS']=true;
    window.__youmuseTrafficExcluded=internal?'internal':test?'test':'preview';
  }
})();
