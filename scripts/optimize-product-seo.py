#!/usr/bin/env python3
"""Apply product SEO within the existing HTML template; never regenerate its design.
Run with --groups 1 for the 32-product pilot or --groups 1,2,3,4 for all products.
Uses existing visible specification text, not inferred image properties or new promises.
"""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit
from PIL import Image
import re,json,html,argparse
ROOT=Path(__file__).resolve().parents[1];BASE='https://youmusehats.com'
GROUPS=[['dad-hats','baseball-caps'],['flat-brim-caps','golf-caps','rope-hats','visor-hats','straw-hats','five-panel-hats'],['trucker-hats','bucket-hats','beanies','performance-hats','fedora-hats','wide-brim-sun-hats'],['artist-caps','berets','cowboy-hats','legionnaire-hats','newsboy-caps']]
GUIDES={
'dad-hats':['custom-hat-sample-checklist','cotton-vs-polyester-custom-caps'], 'baseball-caps':['custom-baseball-caps-for-brands','custom-hat-logo-artwork-guide'], 'flat-brim-caps':['snapback-strapback-fitted-cap-closures','3d-puff-vs-flat-embroidery-caps'], 'golf-caps':['custom-sports-team-hats-ordering-guide','custom-hat-colors-fabrics'], 'rope-hats':['custom-hat-sample-checklist','custom-hat-logo-artwork-guide'], 'visor-hats':['choose-custom-hat-style','custom-hat-quality-checklist'], 'straw-hats':['choose-custom-hat-style','custom-hat-labels-packaging'], 'five-panel-hats':['custom-hat-logo-artwork-guide','snapback-strapback-fitted-cap-closures'], 'trucker-hats':['custom-trucker-hats-wholesale-guide','embroidery-vs-patches'], 'bucket-hats':['choose-custom-hat-style','custom-hat-colors-fabrics'], 'beanies':['custom-hat-labels-packaging','custom-hat-sample-checklist'], 'performance-hats':['cotton-vs-polyester-custom-caps','custom-hat-quality-checklist'], 'fedora-hats':['choose-custom-hat-style','custom-hat-labels-packaging'], 'wide-brim-sun-hats':['choose-custom-hat-style','custom-hat-quality-checklist'], 'artist-caps':['choose-custom-hat-style','custom-hat-sample-checklist'], 'berets':['choose-custom-hat-style','embroidery-vs-patches'], 'cowboy-hats':['choose-custom-hat-style','custom-hat-labels-packaging'], 'legionnaire-hats':['choose-custom-hat-style','custom-hat-quality-checklist'], 'newsboy-caps':['choose-custom-hat-style','custom-hat-sample-checklist']}
def text(s):return html.unescape(re.sub('<[^>]+>',' ',s)).strip()
def esc(s):return html.escape(str(s),quote=True)
class Tags(HTMLParser):
 def __init__(self,s):super().__init__();self.images=[];self.feed(s)
 def handle_starttag(self,t,a):
  if t=='img':self.images.append(dict(a))
def panel(s,id):return re.search(r'<section\b[^>]*id="'+id+r'"[^>]*>.*?</section>',s,re.S)
def content(s,id,body):
 m=panel(s,id);assert m,id
 return s[:m.start()]+re.sub(r'^(<section[^>]*>).*?(</section>)$',lambda x:x[1]+body+x[2],m[0],flags=re.S)+s[m.end():]
def meta(s,key,value,prop=False):
 attr='property'if prop else'name';pat=r'<meta\b(?=[^>]*\b'+attr+r'=["\']'+re.escape(key)+r'["\'])[^>]*>'
 s=re.sub(pat,'',s,flags=re.I);return s.replace('</head>',f'<meta {attr}="{key}" content="{esc(value)}">\n</head>',1)
def optimize(cat,p,idx,ps):
 f=ROOT/'products'/cat/(p['slug']+'.html');s=f.read_text();url=f'{BASE}/products/{cat}/{p["slug"]}';name=p['name'];category=cat.replace('-',' ').title()
 sp=panel(s,'panel-specification');spec={text(k):text(v)for k,v in re.findall(r'<th[^>]*>(.*?)</th>\s*<td>(.*?)</td>',sp[0],re.S)}
 construction=spec.get('Construction')or', '.join(filter(None,[spec.get('Panel style'),spec.get('Brim')]))
 artwork=spec.get('Logo artwork')or spec.get('Logo placement')or p.get('craft')or spec.get('Logo technique','')
 fabric=next((spec[k]for k in ['Fabric & material options','Fabric options','Fabric','Material','Fabric & material']if spec.get(k)), '')
 craft=spec.get('Logo technique')or p.get('craft','');fit=spec.get('Fit & closure')or spec.get('Fit')or spec.get('Back closure','')
 title=(''if name.lower().startswith('custom ')else'Custom ')+name+' | YOUMUSE'
 # Product identity and its existing distinguishing detail stay ahead of procurement language.
 description=f'{name}. '+(f'{artwork[0].upper()+artwork[1:].rstrip(".")}. 'if artwork and artwork.lower()not in name.lower() else'')+'Discuss fabric, fit, logo artwork and sample approval for your custom order.'
 s=re.sub(r'<title>.*?</title>',lambda m:'<title>'+esc(title)+'</title>',s,count=1,flags=re.S)
 for k,v,prop in [('description',description,False),('og:title',title,True),('og:description',description,True),('og:type','product',True),('og:url',url,True),('twitter:card','summary_large_image',False)]:s=meta(s,k,v,prop)
 # Keep good, distinct existing introductions; scope the buying question to the shown decoration.
 intro=re.search(r'<p class="intro">(.*?)</p>',s,re.S)
 if intro and 'data-seo-buying-note'not in s:
  note=f' Confirm the {craft.lower()} detail at its finished size and review the selected material on an approved sample.'if craft else' Confirm the selected materials and fit on an approved sample.'
  s=s[:intro.start()]+f'<p class="intro" data-seo-buying-note="true">'+intro[1]+esc(note)+'</p>'+s[intro.end():]
 # Existing tab layout and its knowledge remain; replace only our own appended block on rerun.
 m=panel(s,'panel-description');body=re.sub(r'^<section[^>]*>|</section>$','',m[0]);body=re.sub(r'<div data-product-seo-guide="true">.*?</div>','',body,flags=re.S)
 checks=[];c=craft.lower()
 if 'embro' in c:checks=['Check stitch edges and small lettering at the requested logo width. Review backing and inside comfort on the selected fabric.','Compare thread colours in the sample lighting and agree which artwork details need simplifying before production.']
 elif any(x in c for x in ['print','transfer','sublim']):checks=['Review small lettering, coverage and colour contrast on the actual fabric. Agree any wash or abrasion test before approving a durability claim.','Compare the printed edge and hand feel on a decorated sample. Confirm artwork resolution and the intended print dimensions.']
 elif any(x in c for x in ['patch','label','badge']):checks=['Approve the patch or label at actual size, including its border and attachment. Check the reverse and inside comfort after sewing.','Review badge alignment against the nearest seam. Keep the approved artwork, attachment method and trim reference for repeat orders.']
 elif any(x in c for x in ['rhinestone','stud','metal','pin']):checks=['Check the placement and attachment of each decorative element. Agree a suitable attachment test and review the finished inside surface.','Review the decoration with the intended wearer and care instructions. Confirm attachment security rather than assuming a performance rating.']
 else:checks=['Review the placement, attachment and inside finish of the shown detail. Confirm the artwork revision on the approval sample.','Compare the finished detail with its artwork at actual size. Agree material and attachment requirements before production.']
 guides=GUIDES[cat];other=[ps[(idx+1)%len(ps)],ps[(idx+len(ps)//2)%len(ps)]]
 body+=f'<div data-product-seo-guide="true"><h2>Buying notes for {esc(name)}</h2><p>{esc(checks[idx%len(checks)])}</p><p>'+esc(f'For this {category.lower()} project, record the colour and size breakdown, intended logo dimensions, labels, packaging and destination. {("The listed material choices are options, not a confirmed fibre composition. "if fabric else"")}Ask for the selected specification, sample charges and production schedule in the quotation.')+'</p><p>Compare '+ ' and '.join(f'<a href="/products/{cat}/{q["slug"]}">{esc(q["name"])}</a>'for q in other)+f' in the <a href="/hat-styles/{cat}">{esc(category.lower())} collection</a>.</p><p>Procurement guides: '+ ' and '.join(f'<a href="/articles/{g}">{esc(g.replace("-"," "))}</a>'for g in guides)+'.</p></div>'
 s=content(s,'panel-description',body)
 # Unverified fixed prices/transit/production promises are not carried into new SEO copy.
 s=re.sub(r'(<th[^>]*>Samples</th><td>).*?(</td>)',r'\1Sample availability and charges confirmed for the specification\2',s,flags=re.S)
 s=s.replace('Typical production is around 7 days after sample approval; larger orders may require 15–20 days. Your confirmed schedule follows the final specification and quantity.','Production is scheduled after the specification and sample are approved. Confirm the production and dispatch dates for your quantity, materials and decoration in the quotation.')
 s=re.sub(r'Selected international express services offer 3[–-]5-day transit options, depending on destination and customs clearance\.', 'Transit estimates depend on the selected service, destination and customs clearance and are confirmed with the freight quotation.',s)
 # Existing thumbnail buttons already label the views; keep their decorative alt empty.
 def img(m):
  t=m[0];main='fetchpriority' in t and 'high' in t
  if not re.search(r'\bloading=',t):t=t[:-2]+' loading="'+('eager'if main else'lazy')+'"/>'if t.endswith('/>')else t[:-1]+' loading="lazy">'
  if not re.search(r'\bdecoding=',t):t=t[:-2]+' decoding="async"/>'if t.endswith('/>')else t[:-1]+' decoding="async">'
  return t
 # Restrict scheduling attributes to main product content, leaving header/footer/contact code exact.
 a=s.index('<main');b=s.index('</main>',a);s=s[:a]+re.sub(r'<img\b[^>]*>',img,s[a:b])+s[b:]
 images=[]
 gallery=re.search(r'<section\b(?=[^>]*class="capvora-detail-gallery")[^>]*>.*?</section>',s,re.S)[0]
 for x in Tags(gallery).images:
  if x.get('src') and x.get('alt'):
   u=urljoin(url,x['src']);natural=Image.open(ROOT/urlsplit(u).path.lstrip('/'))
   if u not in [i['contentUrl']for i in images]:images.append({'@type':'ImageObject','contentUrl':u,'url':u,'caption':x['alt'],'width':natural.width,'height':natural.height})
 assert images,name;s=meta(s,'og:image',images[0]['contentUrl'],True);s=meta(s,'og:image:alt',images[0]['caption'],True)
 crumb=[(BASE+'/','Home'),(BASE+'/all-hat-styles','Hat Styles'),(BASE+'/hat-styles/'+cat,category),(url,name)]
 graph={'@context':'https://schema.org','@graph':[{'@type':'Product','@id':url+'#product','url':url,'name':name,'description':description,'brand':{'@type':'Brand','name':'YOUMUSE'},'category':category,'image':images,'additionalProperty':[{'@type':'PropertyValue','name':k,'value':v}for k,v in spec.items()if k in ['Construction','Panel style','Brim','Logo technique','Logo artwork','Fit & closure','Fit','Back closure']]},{'@type':'BreadcrumbList','@id':url+'#breadcrumb','itemListElement':[{'@type':'ListItem','position':i+1,'name':n,'item':u}for i,(u,n)in enumerate(crumb)]}]}
 s=re.sub(r'<script[^>]*id="youmuse-product-seo"[^>]*>.*?</script>','',s,flags=re.S);s=s.replace('</head>','<script type="application/ld+json" id="youmuse-product-seo">'+json.dumps(graph,ensure_ascii=False).replace('</','<\\/')+'</script>\n</head>',1)
 # Add visible product label to match the breadcrumb trail without a new component.
 s=re.sub(r'(<nav\b(?=[^>]*class="capvora-catalog-breadcrumb")[^>]*>)(.*?)(</nav>)',lambda m:m[1]+ ' / '.join(f'<a href="{u.replace(BASE,"")}">{esc(n)}</a>'for u,n in crumb[:-1])+' / <span aria-current="page">'+esc(name)+'</span>'+m[3],s,count=1,flags=re.S)
 f.write_text(s)
 return {'url':url,'category':cat,'name':name,'title':title,'description':description,'main_keyword':'custom '+name.lower(),'secondary_keywords':[f'custom {category.lower()}',craft.lower(),f'private label {category.lower()}'],'search_intent':'B2B specific style and customization inquiry','volume':'待核实','competition':'待核实','rank':'待核实','facts_source':str(f.relative_to(ROOT))+' existing visible specification, baseline dfecce0','fabric_options':fabric,'construction':construction,'decoration':artwork,'craft':craft,'fit':fit,'schema_images':len(images),'guide_urls':[BASE+'/articles/'+g for g in guides]}
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--groups',default='1,2,3,4');args=ap.parse_args();chosen={int(x)for x in args.groups.split(',')};catalogue=json.loads((ROOT/'data/products.json').read_text())['categories'];manifest_path=ROOT/'data/product-seo.json';old=json.loads(manifest_path.read_text())if manifest_path.exists()else[];rows={r['url']:r for r in old}
 n=0
 for gi,cats in enumerate(GROUPS,1):
  if gi not in chosen:continue
  for cat in cats:
   ps=catalogue[cat]
   for idx,p in enumerate(ps):
    if p.get('status')!='published':continue
    x=optimize(cat,p,idx,ps);x['group']=gi;rows[x['url']]=x;n+=1
 manifest_path.write_text(json.dumps(list(rows.values()),ensure_ascii=False,indent=2)+'\n');print('optimized',n,'manifest',len(rows))
