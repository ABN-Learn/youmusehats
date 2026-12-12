#!/usr/bin/env python3
"""Apply the approved article manifest without regenerating templates or business scripts.
Use --pilot for the three reviewed pilot articles, then run without flags for all 27.
"""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit,unquote
from PIL import Image
import json,re,html,argparse
ROOT=Path(__file__).resolve().parents[1];BASE='https://youmusehats.com'
class Tags(HTMLParser):
 def __init__(self,s):super().__init__();self.imgs=[];self.links=[];self.feed(s)
 def handle_starttag(self,t,a):
  if t=='img':self.imgs.append(dict(a))
  if t=='a':self.links.append(dict(a).get('href',''))
def plain(s):return re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]*>',' ',s))).strip()
def esc(s):return html.escape(str(s),quote=True)
def meta(s,key,value,prop=False):
 a='property'if prop else'name';pat=r'<meta\b(?=[^>]*\b'+a+r'=["\']'+re.escape(key)+r'["\'])[^>]*>'
 s=re.sub(pat,'',s,flags=re.I);return s.replace('</head>',f'<meta {a}="{key}" content="{esc(value)}">\n</head>',1)
def dimension(m):
 t=m[0];a=Tags(t).imgs[0];u=urljoin(BASE+'/',a.get('src',''));f=ROOT/unquote(urlsplit(u).path.lstrip('/'))
 if urlsplit(u).netloc=='youmusehats.com'and f.exists()and(not a.get('width')or not a.get('height')):
  im=Image.open(f)
  for k,v in [('width',im.width),('height',im.height)]:
   if not a.get(k):t=re.sub(r'\s*/?>$',f' {k}="{v}">',t)
 if not a.get('decoding'):t=re.sub(r'\s*/?>$',' decoding="async">',t)
 if not a.get('loading'):t=re.sub(r'\s*/?>$',' loading="'+('eager'if a.get('fetchpriority')=='high'else'lazy')+'">',t)
 return t
CLUSTER_EN={'帽子面料与材质':'Materials and fabric selection','Logo刺绣印花及徽章工艺':'Logo artwork and decoration','帽型与产品选择':'Hat style and fit selection','MOQ价格及批发采购':'Quantities, costs and wholesale buying','样品验收及质量控制':'Sampling and quality approval','OEM ODM及生产流程':'Manufacturing and production planning','Private Label品牌定制':'Private-label brand details','国际运输及海外采购':'International ordering and delivery'}
def improve(p):
 f=ROOT/'articles'/(p['slug']+'.html');s=f.read_text();main=re.search(r'<main\b.*?</main>',s,re.S);assert main,p['slug'];v=main[0]
 # Preserve the original substantive text; remove only the previously appended enhancement on reruns.
 v=re.sub(r'<section\b[^>]*id="seo-buyer-decision"[^>]*>.*?</section>','',v,flags=re.S)
 # Fixed time/price claims are not supported by a project-specific quotation.
 def fact(m):
  t=m[0];q=plain(t)
  if re.search(r'(?:sample fees start|samples start|YOUMUSE samples start)',q,re.I):
   if 'shipping' in q.lower():return '<p>Ask for a written breakdown of the sample, any revisions and sample freight. Confirm the cost for the selected design before work starts.</p>'
   return '<p>Request a sample for the selected style and confirm its charges, revision scope and shipping in the project quotation.</p>'
  if re.search(r'(?:typical|typically|standard production|standard custom|production may be).*?(?:seven days|7[–-]10 days|7 days)',q,re.I):
   return '<p>Confirm the production schedule after the artwork, materials, sample and quantity are agreed. Sourcing, revisions and the inspection plan can affect dispatch. Orders ship from China; request transit and freight separately for the actual route.</p>'
  if re.search(r'(?:3[–-]5.day|3[–-]5 day)',q,re.I)and any(w in q.lower()for w in ['express','transit','shipping']):
   return '<p>Request the current route-specific transit estimate and service scope for the destination. Transit begins after carrier collection and is separate from production; customs, handling and final delivery can affect arrival.</p>'
  return t
 v=re.sub(r'<p\b[^>]*>.*?</p>',fact,v,flags=re.S)
 # A consistent visible breadcrumb supports the same three-level structured trail.
 h1=plain(re.search(r'<h1\b[^>]*>(.*?)</h1>',v,re.S)[1]);crumb=f'<a href="/">Home</a> / <a href="/blog">Buying guides</a> / <span aria-current="page">{esc(h1)}</span>'
 v=re.sub(r'(<(?:nav|div)\b[^>]*class="(?:yg-crumb|crumb)"[^>]*>).*?(</(?:nav|div)>)',lambda m:m[1]+crumb+m[2],v,count=1,flags=re.S)
 # Keep the table's design; give overflowing content a keyboard and touch reading region.
 v=re.sub(r'<div class="yg-table"[^>]*>', '<div class="yg-table" tabindex="0" role="region" aria-label="Comparison table; scroll horizontally if needed">',v)
 # Standalone guide templates have unwrapped tables; wrap only those for mobile overflow.
 if 'class="colors-guide"'in v or'class="closures-guide"'in v:
  v=re.sub(r'<div class="ym-table-scroll"[^>]*>(<table\b.*?</table>)</div>',lambda m:m[1],v,flags=re.S)
  v=re.sub(r'<table\b.*?</table>',lambda m:'<div class="ym-table-scroll" tabindex="0" role="region" aria-label="Comparison table; scroll horizontally if needed">'+m[0]+'</div>',v,flags=re.S)
 v=re.sub(r'<img\b[^>]*>',dimension,v)
 # Expose the additional decision point through the existing in-page contents.
 def toc(m):
  body=m[0]
  if 'href="#'not in body:return body
  body=re.sub(r'<li data-seo-toc="true">.*?</li>','',body,flags=re.S)
  body=re.sub(r'<a data-seo-toc="true".*?</a>','',body,flags=re.S)
  link=f'<a data-seo-toc="true" href="#seo-buyer-decision">{esc(p["decision_heading"])}</a>'
  return body.replace('</ul>','<li data-seo-toc="true">'+link+'</li></ul>',1)if'</ul>'in body else body.replace('</nav>',link+'</nav>')
 v=re.sub(r'<nav\b[^>]*>.*?</nav>',toc,v,flags=re.S)
 oldlinks={urljoin(p['url'],x).replace('.html','')for x in Tags(v).links}
 links=[]
 for slug in p['related_articles']:
  url=BASE+'/articles/'+slug
  if url not in oldlinks:
   q=next(x for x in plans if x['slug']==slug);links.append((url,q['title'].replace(' | YOUMUSE','')))
 for url,label in [(BASE+p['business_url'],p['business_url'][1:].replace('-',' ').capitalize()+' service'),(BASE+p['category_url'],p['category_url'].split('/')[-1].replace('-',' ')+' styles'),(BASE+p['product_url'],p['product_name'])]:
  if url not in oldlinks:links.append((url,label))
 more='<p>Continue your review: '+', '.join(f'<a href="{u.replace(BASE,"")}">{esc(label)}</a>'for u,label in links)+'.</p>'if links else''
 block=f'<section id="seo-buyer-decision" class="editorial-section"><h2>{esc(p["decision_heading"])}</h2><p>{esc(p["decision_text"])}</p>{more}</section>'
 # The new decision point stays in the existing reading column, before its CTA.
 candidates=[v.find('<section class="yg-cta"'),v.find('<div class="cta"'),v.find('<section><h2>Plan Your Custom Hat')];at=next((n for n in candidates if n>=0),v.rfind('</main>'));v=v[:at]+block+v[at:]
 s=s[:main.start()]+v+s[main.end():]
 if '/assets/y-m-article-guide.css'not in s:s=s.replace('</head>','<link rel="stylesheet" href="/assets/y-m-article-guide.css">\n</head>',1)
 s=re.sub(r'<title>.*?</title>',lambda m:'<title>'+esc(p['title'])+'</title>',s,count=1,flags=re.S)
 for k,value,prop in [('description',p['description'],False),('og:title',p['title'],True),('og:description',p['description'],True),('og:type','article',True),('og:url',p['url'],True),('twitter:card','summary_large_image',False)]:s=meta(s,k,value,prop)
 ims=Tags(v).imgs;image=next((a for a in ims if a.get('alt')and a.get('src')),None)
 images=[]
 if image:
  u=urljoin(p['url'],image['src']);s=meta(s,'og:image',u,True);s=meta(s,'og:image:alt',image['alt'],True)
  fimg=ROOT/urlsplit(u).path.lstrip('/');im=Image.open(fimg);images=[{'@type':'ImageObject','url':u,'contentUrl':u,'caption':image['alt'],'width':im.width,'height':im.height}]
 # Replace only the Article/Breadcrumb graph; never touch analytics or operational JS.
 def oldschema(m):
  try:d=json.loads(m[1])
  except:return m[0]
  entries=d.get('@graph',[d]);types={t for x in entries for t in(x.get('@type',[])if isinstance(x.get('@type'),list)else[x.get('@type')])}
  return ''if types&{'Article','BlogPosting','BreadcrumbList'}else m[0]
 s=re.sub(r'<script\b[^>]*type="application/ld\+json"[^>]*>(.*?)</script>',oldschema,s,flags=re.S)
 graph={'@context':'https://schema.org','@graph':[{'@type':'Article','@id':p['url']+'#article','url':p['url'],'mainEntityOfPage':{'@type':'WebPage','@id':p['url']},'headline':h1,'description':p['description'],'inLanguage':'en','articleSection':CLUSTER_EN[p['cluster']],'image':images,'publisher':{'@type':'Organization','name':'YOUMUSE','url':BASE+'/','logo':{'@type':'ImageObject','url':BASE+'/assets/youmuse-silver-logo.webp'}}},{'@type':'BreadcrumbList','@id':p['url']+'#breadcrumb','itemListElement':[{'@type':'ListItem','position':i+1,'name':label,'item':u}for i,(label,u)in enumerate([('Home',BASE+'/'),('Buying guides',BASE+'/blog'),(h1,p['url'])])]}]}
 s=s.replace('</head>','<script type="application/ld+json" id="youmuse-article-seo">'+json.dumps(graph,ensure_ascii=False).replace('</','<\\/')+'</script>\n</head>',1)
 s=re.sub(r'<!doctype html>\s*','',s,flags=re.I);s='<!doctype html>\n'+s.lstrip();f.write_text(s)
 return {'slug':p['slug'],'priority':p['priority'],'image':image,'links_added':[u for u,label in links]}
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--pilot',action='store_true');args=ap.parse_args();plans=json.loads((ROOT/'data/article-seo.json').read_text());done=[improve(p)for p in plans if not args.pilot or p['pilot']];print(json.dumps(done,ensure_ascii=False,indent=2))
