(function () {
  'use strict';
  if (window.__youmuseGrowthLoaded) return;
  window.__youmuseGrowthLoaded = true;
  const node = document.getElementById('youmuse-growth-config');
  if (!node) return;
  let config;
  try { config = JSON.parse(node.textContent); } catch { return; }
  const live = location.hostname === 'youmusehats.com';
  const testing = new URLSearchParams(location.search).get('ym_test') === '1';
  const pagePath = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
  const safePath = /^\/[a-z0-9/_-]*$/i.test(pagePath) ? pagePath : '/';
  const pageType = safePath.startsWith('/products/') ? 'product' : safePath.startsWith('/hat-styles/') ? 'category' :
    safePath.startsWith('/articles/') ? 'article' : safePath === '/contact' ? 'contact' : safePath === '/' ? 'home' : 'service';
  let enabled = live && !testing && config.analyticsEnabled === true && config.measurementId === 'G-GTYXBMGHDS' &&
    config.propertyId === '565829690' && navigator.doNotTrack !== '1' && window['ga-disable-' + config.measurementId] !== true;
  const allowedEvents = new Set(['page_view','view_item','quote_click','email_click','whatsapp_click','form_start','generate_lead','inquiry_error']);
  function track(name, values) {
    if (!enabled || !allowedEvents.has(name) || typeof window.gtag !== 'function') return;
    const parameters = {send_to: config.measurementId, page_path: safePath, page_type: pageType};
    // Never pass user-entered fields, href querystrings, email, phone or artwork.
    for (const key of ['form_id','entry_point','submission_reference','error_type','item_id']) {
      const value = values?.[key];
      if (typeof value === 'string' && /^[a-z0-9_/-]{1,150}$/i.test(value)) parameters[key] = value;
    }
    if (name === 'view_item' && parameters.item_id) {
      parameters.items = [{item_id: parameters.item_id}];
      delete parameters.item_id;
    }
    window.gtag('event', name, parameters);
  }
  if (enabled) {
    const tags = Array.from(document.querySelectorAll('script[src*="googletagmanager.com/gtag/js"]'));
    const ids = tags.map(tag => { try { return new URL(tag.src).searchParams.get('id'); } catch { return ''; } });
    if (ids.some(id => id && id !== config.measurementId)) enabled = false;
    else {
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
      if (!ids.includes(config.measurementId)) {
        window.gtag('js', new Date());
        let referrer = '';
        try { referrer = new URL(document.referrer).origin + '/'; } catch { /* no referrer */ }
        window.gtag('config', config.measurementId, {send_page_view:false,
          page_location:location.origin + safePath,page_referrer:referrer,
          allow_google_signals:false,allow_ad_personalization_signals:false});
        const tag = document.createElement('script');
        tag.async = true;
        tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + config.measurementId;
        document.head.appendChild(tag);
        track('page_view');
      }
      // Homepage already has one legacy config/page_view. Do not configure or
      // emit a second page_view when that existing loader is present.
      if (pageType === 'product') track('view_item',{item_id:safePath.split('/').pop()});
    }
  }
  const started = new WeakSet();
  const receipts = new Set();
  const forms = new Map();
  let attribution = {};
  for (const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term']) {
    const value = new URLSearchParams(location.search).get(key);
    if (value && /^[a-z0-9 _.-]{1,80}$/i.test(value)) attribution[key] = value;
  }
  // Attribution identifiers only. Never put contact details in browser storage.
  try {
    if (Object.keys(attribution).length) sessionStorage.setItem('ym-campaign',JSON.stringify(attribution));
    else {
      const saved=JSON.parse(sessionStorage.getItem('ym-campaign') || '{}');
      for(const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term']) {
        if(typeof saved[key] === 'string' && /^[a-z0-9 _.-]{1,80}$/i.test(saved[key])) attribution[key]=saved[key];
      }
    }
  } catch { /* storage may be disabled */ }
  document.addEventListener('click', function (event) {
    const element = event.target.closest?.('a,button');
    if (!element) return;
    let url;
    try { url = new URL(element.getAttribute('href') || '',location.href); } catch { return; }
    const entry = element.closest('#quoteModal') ? 'modal' : element.closest('footer') ? 'footer' : element.closest('header') ? 'header' : 'page';
    if (url.protocol === 'mailto:' && url.pathname.toLowerCase() === 'info@youmusehats.com') track('email_click',{entry_point:entry});
    else if (url.hostname === 'wa.me' && url.pathname === '/8618316659831') track('whatsapp_click',{entry_point:entry});
    else if (/openQuote\s*\(/.test(element.getAttribute('onclick') || '') ||
      (url.origin === location.origin && url.pathname.replace(/\.html$/,'') === '/contact' && /quote|inquir/i.test(element.textContent))) track('quote_click',{entry_point:entry});
  },true);
  document.addEventListener('focusin', function(event) {
    const form=event.target.closest?.('form');
    if (!form || !['quoteForm','contact-inquiry','about-inquiry-form'].includes(form.id) || started.has(form)) return;
    started.add(form); track('form_start',{form_id:form.id});
  });
  // Preserve all current destinations unless an owner-confirmed account is set.
  for (const [label,url] of [['Facebook',config.facebook],['Instagram',config.instagram]]) {
    if (!url) continue;
    document.querySelectorAll('a[aria-label="'+label+'"],a[title="'+label+' link can be added later"]').forEach(link=>{
      link.href=url; link.target='_blank'; link.rel='noopener noreferrer'; link.title=label;
    });
  }
  if (!config.emailEnabled || !live) return;
  const styles=document.createElement('style');
  styles.textContent='.ym-inquiry-status,.ym-inquiry-backup,.ym-inquiry-privacy,.ym-verification{grid-column:1/-1;max-width:100%;overflow-wrap:anywhere}.ym-inquiry-status{font-size:1rem;line-height:1.5}.ym-inquiry-status[data-state="error"]{color:#9b1c1c}.ym-inquiry-status[data-state="success"]{color:#14532d}.ym-inquiry-backup{font-size:.95rem}.ym-inquiry-backup a{text-decoration:underline}.ym-inquiry-privacy{font-size:.875rem;line-height:1.5}.ym-verification{overflow-x:auto}';
  document.head.appendChild(styles);
  const securityScript=document.createElement('script');
  securityScript.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  securityScript.async=true;
  const initForms = function () {
    for (const [form,state] of forms) {
      if (state.widget !== null || !window.turnstile) continue;
      try {
        state.widget=window.turnstile.render(state.verification,{sitekey:config.turnstileSiteKey,action:'inquiry',size:'flexible',
          callback:token=>{state.token=token;},'expired-callback':()=>{state.token='';},
          'error-callback':()=>{state.token='';show(state,'Verification is unavailable. Please use WhatsApp or email.','error');}});
      } catch { show(state,'Verification is unavailable. Please use WhatsApp or email.','error'); }
    }
  };
  securityScript.addEventListener('load',initForms);
  securityScript.addEventListener('error',()=>{for(const state of forms.values())show(state,'Verification could not load. Please use WhatsApp or email.','error');});
  function show(state,text,mode) { state.status.textContent=text;state.status.dataset.state=mode; }
  document.querySelectorAll('#quoteForm,#contact-inquiry,#about-inquiry-form').forEach(form=>{
    if (form.tagName !== 'FORM') return;
    const button=form.querySelector('[type="submit"]');
    if (!button) return;
    button.textContent='Send Inquiry';
    const note=form.querySelector('.form-note,.about-inquiry-note');
    if (note) note.textContent='Send your project details to YOUMUSE. Use email or WhatsApp to share artwork.';
    if(form.id==='quoteForm'){
      const description=form.previousElementSibling;
      if(description?.classList.contains('note'))description.textContent='Tell us about your project. You will see a reference after your inquiry is accepted for delivery.';
    }
    const honeypot=document.createElement('input');honeypot.type='hidden';honeypot.name='website';form.appendChild(honeypot);
    const verification=document.createElement('div');verification.className='ym-verification';form.insertBefore(verification,button.closest('.wide') || button);
    const status=document.createElement('p');status.className='ym-inquiry-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');form.appendChild(status);
    const backup=document.createElement('p');backup.className='ym-inquiry-backup';
    backup.innerHTML='Prefer another way? <a href="https://wa.me/8618316659831" target="_blank" rel="noopener noreferrer">WhatsApp</a> or <a href="mailto:info@youmusehats.com">info@youmusehats.com</a>.';
    form.appendChild(backup);
    const privacy=document.createElement('p');privacy.className='ym-inquiry-privacy';privacy.textContent='We use your contact and project details to respond to this inquiry. Do not include payment details, passwords or sensitive personal documents.';form.appendChild(privacy);
    forms.set(form,{button,verification,status,token:'',widget:null,pending:false,requestId:'',snapshot:'',accepted:false});
  });
  document.head.appendChild(securityScript);
  // Capture before legacy target handlers so one submit cannot also open WhatsApp.
  document.addEventListener('submit',async function(event) {
    const form=event.target,state=forms.get(form);
    if (!state) return;
    event.preventDefault();event.stopImmediatePropagation();
    if (state.pending || state.accepted) return;
    if (!form.reportValidity()) return;
    if (!state.token) {show(state,'Please complete verification before sending.','error');return;}
    const data=new FormData(form),payload={};
    for (const key of ['name','email','phone','company','country','style','quantity','color','delivery','details','website']) payload[key]=String(data.get(key)||'').trim();
    payload.details=payload.details || String(data.get('message')||'').trim() || 'Hat style: '+payload.style+'; quantity: '+payload.quantity;
    payload.sourcePath=safePath;payload.attribution=attribution;
    const snapshot=JSON.stringify(payload);
    if(snapshot!==state.snapshot){state.snapshot=snapshot;state.requestId=crypto.randomUUID();}
    payload.requestId=state.requestId;payload.turnstileToken=state.token;
    state.pending=true;state.button.disabled=true;form.setAttribute('aria-busy','true');show(state,'Sending your inquiry…','pending');
    try {
      const response=await fetch('/api/inquiries',{method:'POST',headers:{'Content-Type':'application/json'},
        credentials:'same-origin',signal:AbortSignal.timeout(30000),body:JSON.stringify(payload)});
      const result=await response.json();
      if(!response.ok || result.accepted!==true || result.reference!==state.requestId) throw new Error('send');
      state.accepted=true;
      show(state,'Your inquiry has been accepted for email delivery. Reference: '+result.reference+'. If you do not hear back, please contact us by WhatsApp or email.','success');
      state.button.textContent='Inquiry Submitted';
      if(!receipts.has(result.reference)){receipts.add(result.reference);track('generate_lead',{form_id:form.id,submission_reference:result.reference});}
    } catch {
      show(state,'We could not confirm your submission. Please retry or use WhatsApp or info@youmusehats.com. Your details remain in this form.','error');
      track('inquiry_error',{form_id:form.id,error_type:'unconfirmed'});
    } finally {
      state.pending=false;state.button.disabled=state.accepted;form.removeAttribute('aria-busy');state.token='';
      if(window.turnstile && state.widget!==null)window.turnstile.reset(state.widget);
    }
  },true);
})();
