import {readdirSync,readFileSync,existsSync} from 'node:fs';
import sharp from 'sharp';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {parse, TEXT_NODE} from 'ultrahtml';
import {querySelector, querySelectorAll} from 'ultrahtml/selector';
import {decodeHTML} from 'entities';
import {site,treatments,profiles} from '../src/config/site.ts';
import {routePairs,alternatesFor,pairFor,localPath,excludedFromSitemap} from '../src/data/routes.mjs';
// Private CV values live in a local, untracked file; the check is skipped where it is absent (repository, CI).
const privateData=existsSync('private-checks.txt')?new RegExp(readFileSync('private-checks.txt','utf8').trim(),'i'):null;
const visibleText=node=>{
 if(!node)return '';
 if(node.type===TEXT_NODE)return decodeHTML(node.value);
 if(['script','style','nav','button'].includes(node.name)||node.attributes&&('hidden' in node.attributes||node.attributes['aria-hidden']==='true'||(node.attributes.class||'').split(/\s+/).includes('sr-only')))return '';
 return (node.children||[]).map(visibleText).join(' ');
};
// UI checks include navigation; treatment counts deliberately exclude it.
const uiText=node=>node?.type===TEXT_NODE?decodeHTML(node.value):['script','style'].includes(node?.name)?'':(node?.children||[]).map(uiText).join(' ');
const normalize=text=>text.replace(/\s+/g,' ').trim();
const textOf=node=>normalize(visibleText(node));
const treatmentWordCount=tree=>normalize(['[data-treatment-copy]','.hero h1','.hero__lead'].flatMap(selector=>querySelectorAll(querySelector(tree,'main'),selector)).map(visibleText).join(' ')).split(/\s+/u).filter(word=>/[\p{L}\p{N}]/u.test(word)).length;
assert.equal(treatmentWordCount(parse('<header>navigation ignored</header><main><h1>unmarked ignored</h1><div data-treatment-copy>Cuida <strong>tu mandíbula</strong> &amp; dientes.<span hidden>hidden words</span><span aria-hidden="true">hidden words</span><span class="sr-only">hidden words</span><script type="application/ld+json">schema ignored</script></div></main><footer>footer ignored</footer>')),4);
assert.equal(routePairs.length,24,'24 ES/EN pairs including the blog');
assert.equal(new Set(routePairs.flat()).size,48,'unique route pairs');
assert.deepEqual(alternatesFor('/unpaired/'),[{lang:'es-EC',path:'/unpaired/'}],'unpaired page only advertises itself');
assert.deepEqual(alternatesFor('/en/unpaired/'),[{lang:'en',path:'/en/unpaired/'}]);
assert.equal(localPath('/tratamientos/cirugia-ortognatica/','en'),'/en/treatments/orthognathic-surgery/');
assert.equal(pairFor('/404')[0],'/404/');
const absolute=path=>new URL(path,site.domain).href;
const output=path=>join('dist',path,'index.html');
const walk=p=>readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(p,e.name)):[join(p,e.name)]);
const files=walk('dist');
// 404.html is Astro's host fallback alias of the canonical /404/ output.
const pages=files.filter(p=>p.endsWith('.html')&&p!=='dist/404.html');
assert.equal(pages.length,48);assert.equal(readFileSync('dist/404.html','utf8'),readFileSync(output('/404/'),'utf8'));
const articleCases=[
 ['/blog/recuperacion-extraccion-cordales/','/en/blog/wisdom-teeth-removal-recovery/','freddy','extraccion-de-cordales'],
 ['/blog/cirugia-ortognatica-o-solo-ortodoncia/','/en/blog/jaw-surgery-or-braces-alone/','cinthya','cirugia-ortognatica'],
 ['/blog/golpe-en-la-cara-fractura-que-hacer/','/en/blog/facial-injury-broken-bone-what-to-do/','freddy','trauma-facial-fracturas'],
];
for(const pair of [['/blog/','/en/blog/'],...articleCases.map(c=>c.slice(0,2))])assert.deepEqual(pairFor(pair[0]),pair,'blog pair exists');
const articleWordCounts=[];
const wordCounts=[];
const pageData=new Map();
const titles=new Set(), descriptions=new Set(), treatmentOgImages=new Set();
for(const [es,en] of routePairs)for(const route of [es,en]){
 const file=output(route);assert.ok(existsSync(file),'missing route '+route);
 pageData.set(route,{html:readFileSync(file,'utf8'),file,en:route.startsWith('/en/')});
}
for(const [route,{html,file:label,en}] of pageData){
 const tree=parse(html);const main=querySelector(tree,'main');const head=querySelector(tree,'head');
 assert.ok(textOf(querySelector(tree,'.footer__legal')).includes(en?"Images generated with AI; the specialists' portraits are based on their real photographs.":'Imágenes generadas con IA; los retratos de los especialistas se basan en sus fotografías reales.'),label+' AI portrait disclosure');
 assert.doesNotMatch(html,/blefaroplastia|otoplastia/i,label+' excluded treatment');
 assert.equal(querySelectorAll(tree,'h1').length,1,label+' H1');
 assert.equal(querySelector(tree,'html').attributes.lang,en?'en':'es-EC',label+' language');
 const title=textOf(querySelector(head,'title'));assert.ok(title.length>0&&title.length<=60,label+' title length '+title.length);
 const desc=decodeHTML(querySelector(head,'meta[name="description"]').attributes.content);assert.ok(desc.length>0&&desc.length<=155,label+' description length '+desc.length);
 assert.doesNotMatch(desc,/^[^.!?]+(?:Quito|Ecuador):/i,label+' natural description opening');
 const kitStyles=['/assets/system.css','/assets/ui/cards.css','/assets/layout/layout.css','/assets/motion/motion.css'];
 assert.deepEqual(querySelectorAll(head,'link[rel="preload"][as="style"]').map(n=>n.attributes.href),kitStyles,label+' kit style preloads');
 for(const href of kitStyles)assert.ok(html.indexOf(`rel="preload" href="${href}"`)<html.indexOf(`rel="stylesheet" href="${href}"`),label+' preload before stylesheet');
 const heroCard=querySelector(main,'.ly-float');
 if(querySelector(main,'.hero--split'))assert.ok(heroCard,label+' shared hero card exists');
 if(heroCard)assert.ok(textOf(heroCard).includes(en?'Consultations in Spanish and English':'Consultas en español e inglés'),label+' bilingual hero card');
 // The native fallback still uses the /404/ canonical.
 assert.equal(querySelector(head,'link[rel="canonical"]').attributes.href,absolute(route),label+' self canonical');
 const alts=querySelectorAll(head,'link[rel="alternate"][hreflang]').map(n=>[n.attributes.hreflang,n.attributes.href]);
 assert.deepEqual(alts,alternatesFor(route).map(a=>[a.lang,absolute(a.path)]),label+' reciprocal hreflang and Spanish x-default');
 assert.equal(querySelector(head,'meta[property="og:locale"]').attributes.content,en?'en_US':'es_EC');
 assert.equal(querySelector(head,'meta[property="og:locale:alternate"]').attributes.content,en?'es_EC':'en_US');
 assert.ok(querySelector(head,'meta[name="twitter:card"]'),label+' Twitter card');
 assert.deepEqual(querySelectorAll(head,'link[rel="stylesheet"]').map(n=>n.attributes.href),['/assets/system.css','/assets/ui/cards.css','/assets/layout/layout.css','/assets/motion/motion.css'],label+' kit styles remain linked; own CSS inlines');
 assert.ok(querySelectorAll(head,'style').length>0,label+' inline own CSS');
 const fonts=querySelectorAll(head,'link[rel="preload"][as="font"]').map(n=>n.attributes.href);
 for(const family of ['text','display'])assert.ok(fonts.some(url=>url.includes(`red-hat-${family}-latin-wght-normal`)&&url.endsWith('.woff2')),label+' preload Latin '+family);

 const schemas=querySelectorAll(head,'script[type="application/ld+json"]').map(n=>JSON.parse(n.children.map(c=>c.value||'').join('')));
 const clinic=schemas.find(s=>Array.isArray(s['@type'])&&s['@type'].includes('MedicalClinic'));assert.ok(clinic,label+' clinic schema');
 assert.equal(clinic['@id'],absolute('/#clinic'));assert.ok(!('inLanguage' in clinic),label+' clinic has no inLanguage');
 assert.equal(clinic.address.streetAddress,site.street);assert.equal(clinic.telephone,site.tel.slice(4));
 assert.ok(!('availableLanguage' in clinic),label+' languages belong to ContactPoint');
 assert.deepEqual(clinic.contactPoint,{'@type':'ContactPoint',telephone:site.tel.slice(4),contactType:'reservations',availableLanguage:['es','en']});
 assert.equal(clinic.description,'Cirugía oral y maxilofacial / Oral and maxillofacial surgery — Quito, Ecuador.');
 assert.equal(clinic.medicalSpecialty,'https://schema.org/Surgical');
 assert.deepEqual(clinic.employee.map(p=>p['@id']),['dra-cinthya-quisiguina','dr-freddy-vivero'].map(slug=>absolute(`/especialistas/${slug}/#person`)));

 assert.match(clinic.image,/^https:\/\//,label+' absolute clinic image');
 assert.ok(existsSync(join('dist',new URL(clinic.image).pathname)),label+' clinic image exists');
 assert.equal(clinic.image,absolute('/images/entremaxilos-equipo.jpg'));
 assert.equal(clinic.alternateName,'Entre Maxilos');
 assert.equal(clinic.logo.url,absolute('/logo-512.png'));
 const logo=await sharp(join('dist',new URL(clinic.logo.url).pathname)).metadata();
 assert.equal(logo.width,logo.height);assert.ok(logo.width>=112);
 assert.ok(readFileSync('dist/images/entremaxilos-equipo.jpg').length<250000);
 for(const schema of schemas)if(['Person','MedicalProcedure','BreadcrumbList'].includes(schema['@type']))assert.ok(!('inLanguage' in schema),label+' invalid inLanguage');
 const og=querySelector(head,'meta[property="og:image"]').attributes.content;
 assert.match(og,/^https:.*\.jpg$/);
 const ogFile=join('dist',new URL(og).pathname);
 assert.ok(readFileSync(ogFile).length<200000,label+' OG under 200 KB');
 const ogMeta=await sharp(ogFile).metadata();
 assert.equal(String(ogMeta.width),querySelector(head,'meta[property="og:image:width"]').attributes.content);
 assert.equal(String(ogMeta.height),querySelector(head,'meta[property="og:image:height"]').attributes.content);
 assert.equal(querySelector(head,'meta[name="twitter:image"]').attributes.content,og);
 if(!excludedFromSitemap(route)){
  assert.ok(textOf(main).includes(site.shortName),label+' clinic named in main text');
  assert.ok(!titles.has(title),label+' duplicate title');titles.add(title);
  assert.ok(!descriptions.has(desc),label+' duplicate description');descriptions.add(desc);
 }
 for(const selector of ['.doctor-portrait','.portrait-slot'])for(const slot of querySelectorAll(main,selector)){
  const portrait=querySelector(slot,'img');assert.ok(portrait,label+' AI portrait');
  assert.equal(portrait.attributes['data-source'],'ai-portrait',label+' honest portrait source');
  assert.match(portrait.attributes['data-photo'],/^(dra-quisiguina|dr-vivero)$/);
  assert.match(portrait.attributes.alt,/maxilofacial|maxillofacial/);
  assert.doesNotMatch(portrait.attributes.src,/logo/);
  if(selector==='.portrait-slot'){
   assert.equal(portrait.attributes.loading,'eager');assert.equal(portrait.attributes.fetchpriority,'high');
  }
 }
 if(['/','/en/','/especialistas/','/en/specialists/'].includes(route)){
  const photo=querySelector(main,'.hero__media img');
  assert.equal(photo.attributes['data-source'],'ai-portrait');
  assert.equal(photo.attributes['data-photo'],route==='/'||route==='/en/'?'team':'team-scrubs');
  assert.ok(photo.attributes.alt.includes('Cinthya Quisiguiña')&&photo.attributes.alt.includes('Freddy Vivero'));
 }
 if(route==='/'||route==='/en/'){
  assert.equal(og,absolute('/images/og-home.jpg'));
  const website=schemas.find(s=>s['@type']==='WebSite');assert.equal(website['@id'],absolute('/#website'));
  const about=textOf(querySelector(main,'.clinic-about')).split(/\s+/).length;assert.ok(about>=40&&about<=60,label+' 40–60 word clinic bio');
 }
 const crumb=schemas.find(s=>s['@type']==='BreadcrumbList');
 if(route!=='/'&&route!=='/en/'){
  assert.ok(!('inLanguage' in crumb));
  const visible=querySelectorAll(tree,'.breadcrumbs li').map(n=>textOf(n.children.find(c=>c.name==='a'||c.name==='span')));
  assert.deepEqual(crumb.itemListElement.map(n=>n.name),visible,label+' breadcrumb text');
  assert.equal(crumb.itemListElement.at(-1).item,absolute(route),label+' breadcrumb URL');
  for(const item of crumb.itemListElement)assert.equal(new URL(item.item).pathname.startsWith('/en/'),en,label+' breadcrumb locale');
 }
 const blogIndex=localPath('/blog/',en?'en':'es');
 assert.equal(textOf(querySelector(tree,`footer a[href="${blogIndex}"]`)),'Blog',label+' footer Blog link');
 assert.ok(!querySelector(tree,`header.nav a[href="${blogIndex}"]:not(.language-switch)`),label+' blog stays out of main nav');
 const articleCase=articleCases.find(c=>c.includes(route));
 if(articleCase){
  const [, ,key,treatment]=articleCase;
  const post=schemas.find(s=>s['@type']==='BlogPosting');assert.ok(post,label+' BlogPosting');
  const doctor=localPath(`/especialistas/${key==='cinthya'?'dra-cinthya-quisiguina':'dr-freddy-vivero'}/`,en?'en':'es');
  const doctorTree=parse(pageData.get(doctor).html);
  const person=querySelectorAll(doctorTree,'script[type="application/ld+json"]').map(n=>JSON.parse(n.children.map(c=>c.value||'').join(''))).find(s=>s['@type']==='Person');
  assert.equal(post.author['@id'],person['@id'],label+' author is existing Person');
  assert.equal(post.publisher['@id'],clinic['@id'],label+' publisher is existing clinic');
  assert.equal(post.author.name,profiles[key].short);assert.equal(post.author.url,absolute(doctor));
  assert.equal(post.publisher.name,site.name);assert.deepEqual(post.publisher.logo,clinic.logo);
  assert.equal(post.headline,textOf(querySelector(main,'h1')));assert.equal(post.description,desc);
  assert.equal(post.inLanguage,en?'en':'es-EC');assert.equal(post.datePublished,'2026-11-26');assert.equal(post.dateModified,'2026-11-26');
  assert.equal(post.mainEntityOfPage['@id'],absolute(route));assert.match(post.image,/^https:\/\//);
  assert.ok(existsSync(join('dist',new URL(post.image).pathname)),label+' schema image exists');
  assert.equal(post.image,og,label+' stable BlogPosting image');
  const crosslinks=querySelectorAll(main,'.article-related a').filter(a=>a.attributes.href.startsWith(blogIndex)&&a.attributes.href!==blogIndex&&a.attributes.href!==route);
  assert.ok(crosslinks.length>=1&&crosslinks.length<=2,label+' same-language article crosslinks');
  assert.equal(querySelector(main,'.article-byline a').attributes.href,doctor,label+' byline doctor');
  assert.equal(textOf(querySelector(main,'.article-byline a')),profiles[key].short,label+' byline name');
  assert.ok(textOf(querySelector(main,'.medical-review')).includes(profiles[key].short),label+' reviewer name');
  assert.match(textOf(querySelector(main,'.medical-review')),en?/reviewed by .*November 2026/i:/revisado por .*noviembre 2026/i);
  const body=querySelector(main,'[data-article-copy]');assert.ok(body,label+' main copy marker');
  const words=textOf(body).split(/\s+/u).filter(w=>/[\p{L}\p{N}]/u.test(w)).length;
  articleWordCounts.push([route,words]);assert.ok(words>=1000&&words<=1500,`${label} article main copy: ${words} (expected 1000–1500)`);
  assert.equal(querySelectorAll(body,'h1').length,0,label+' Markdown starts below H1');
  const sources=querySelectorAll(main,'.article-sources a');assert.ok(sources.length>=3&&sources.length<=5,label+' article sources');
  for(const a of sources){assert.match(a.attributes.href,/^https:\/\//);assert.ok(a.attributes.rel.split(/\s+/).includes('noopener'));assert.ok(textOf(a));}
  const otherTree=parse(pageData.get(articleCase[en?0:1]).html);
  assert.deepEqual(sources.map(a=>a.attributes.href),querySelectorAll(otherTree,'.article-sources a').map(a=>a.attributes.href),label+' article source parity');
  const treatmentPath=localPath(`/tratamientos/${treatment}/`,en?'en':'es');
  assert.ok(querySelector(main,`.article-related a[href="${treatmentPath}"]`),label+' related treatment');
  const treatmentTree=parse(pageData.get(treatmentPath).html);
  assert.equal(querySelectorAll(querySelector(treatmentTree,'main'),`.read-also a[href="${route}"]`).length,1,label+' treatment backlink');
  const treatmentSchema=querySelectorAll(treatmentTree,'script[type="application/ld+json"]').map(n=>JSON.parse(n.children.map(c=>c.value||'').join(''))).find(s=>s['@type']==='MedicalProcedure');
  for(const a of querySelectorAll(tree,'a[href]'))if(a.attributes.href.startsWith(site.whatsapp))assert.ok(new URL(decodeHTML(a.attributes.href)).searchParams.get('text').includes(treatmentSchema.name.toLowerCase()),label+' article WhatsApp treatment');
  if(treatment==='trauma-facial-fracturas'){
   const warning=querySelector(body,'.medical-alert');assert.ok(warning,label+' early emergency box');
   const before=textOf(body).split(textOf(warning))[0].split(/\s+/).length;assert.ok(before<100,label+' red flags near top');
   for(const signal of (en?[/breath/i,/conscious/i,/vision/i,/bleed/i,/clear.*fluid/i,/emergency.*now/i]:[/respirar/i,/conciencia/i,/visi[oó]n/i,/sangrado/i,/l[ií]quido.*transparente/i,/emergencias.*ahora/i]))assert.match(textOf(warning),signal,label+' emergency signal');
  }
 }
 if(route.includes('/blog/')){
  let previous=0;for(const heading of querySelectorAll(main,'h1,h2,h3')){const level=Number(heading.name.slice(1));assert.ok(level<=previous+1,label+' logical heading order');previous=level;}
  if(en)assert.doesNotMatch(normalize(uiText(main)),/\b(Fuentes|Revisado por|noviembre|Lee también|Tratamiento relacionado|Información general para pacientes|cordales)\b/u,label+' Spanish blog UI residue');
 }
 if(route==='/blog/'||route==='/en/blog/'){
  const blog=schemas.find(s=>['Blog','CollectionPage'].includes(s['@type']));assert.ok(blog,label+' index schema');
  assert.equal(blog.inLanguage,en?'en':'es-EC');
  for(const post of blog.blogPost){assert.ok(post.author.name&&post.author.url);assert.equal(post.publisher.name,site.name);assert.deepEqual(post.publisher.logo,clinic.logo);}

  assert.deepEqual(blog.blogPost.map(p=>p.url).sort(),articleCases.map(c=>absolute(c[en?1:0])).sort(),label+' index schema lists articles');
  const items=querySelectorAll(main,'.blog-list > li');assert.equal(items.length,3);
  for(const c of articleCases){const item=items.find(n=>querySelector(n,`a[href="${c[en?1:0]}"]`));assert.ok(item,label+' index article');assert.ok(querySelector(item,'time[datetime="2026-11-26"]'));assert.match(textOf(item),new RegExp(profiles[c[2]].short));assert.ok(querySelector(item,'p'));}
 }
 const isTreatment=/^\/(en\/treatments|tratamientos)\/[^/]+\/$/.test(route);
 if(isTreatment){
  const method=textOf(querySelector(main,'.treatment-section'));
  for(const name of ['Entre Máxilos','Dra. Cinthya Quisiguiña','Dr. Freddy Vivero'])assert.ok(method.includes(name),label+' named treatment team');
  const esRoute=localPath(route,'es');
  const publicationDois={
   '/tratamientos/cirugia-ortognatica/':['10.1016/j.sycrs.2025.100123','10.1155/crid/7742546'],
   '/tratamientos/trauma-facial-fracturas/':['10.35366/119808'],
   '/tratamientos/quistes-y-tumores-maxilares/':['10.1016/j.adoms.2025.100613','10.1155/2024/7126223'],
   '/tratamientos/implantes-dentales-y-cigomaticos/':['10.35366/121108'],
   '/tratamientos/infecciones-faciales-graves/':['10.15381/os.v28i1.29045'],
   '/tratamientos/injertos-oseos-y-elevacion-de-seno/':['10.4103/njms.njms_224_22'],
   '/tratamientos/mentoplastia-perfilamiento-facial/':['10.35366/121713'],
  };
  for(const doi of publicationDois[esRoute]||[])assert.ok(querySelector(main,`.team-publications a[href="https://doi.org/${doi}"]`),label+' matching publication '+doi);
  if(esRoute==='/tratamientos/trauma-facial-fracturas/'){
   const primary=querySelector(querySelector(main,'.btn-row'),'a');assert.equal(primary.attributes.href,site.tel);assert.equal(textOf(primary),en?'Call now':'Llamar ahora');assert.match(primary.attributes.class,/btn--primary/);
   assert.ok(querySelector(main,'.hero .btn--secondary').attributes.href.startsWith(site.whatsapp));
   const sticky=querySelectorAll(tree,'.mobile-actions a');
   assert.equal(sticky[0].attributes.href,site.tel);assert.equal(textOf(sticky[0]),en?'Call':'Llamar');assert.match(sticky[0].attributes.class,/btn--primary/);
   assert.ok(sticky[1].attributes.href.startsWith(site.whatsapp));assert.match(sticky[1].attributes.class,/btn--secondary/);
   assert.equal(querySelector(querySelector(tree,'.nav__actions'),'a').attributes.href,site.tel,label+' trauma header call');
   for(const link of querySelectorAll(tree,'a[href]'))if(link.attributes.href.startsWith(site.whatsapp)){
    const message=new URL(decodeHTML(link.attributes.href)).searchParams.get('text');
    assert.doesNotMatch(message,/agendar|request a consultation/i);assert.match(message,en?/urgent guidance.*facial injury/i:/orientación urgente.*lesión facial/i);
   }
   assert.ok(querySelectorAll(main,'.treatment-section h2').some(h=>/mandíbula fracturada|jaw is fractured/.test(textOf(h))),label+' jaw fracture H2');
  }
  if(esRoute==='/tratamientos/implantes-dentales-y-cigomaticos/'){
   assert.equal(title,en?'Dental and zygomatic implants in Quito | Entre Máxilos':'Implantes dentales y cigomáticos en Quito | Entre Máxilos');
   assert.match(textOf(querySelector(main,'h1')),en?/Dental and zygomatic implants.*Quito/:/Implantes dentales y cigomáticos.*Quito/);
   assert.match(desc,/Ecuador/);assert.match(textOf(querySelector(main,'.hero__lead')),/Ecuador/);
  }
  if(esRoute==='/tratamientos/trastornos-atm-dolor-de-mandibula/')assert.match(textOf(querySelector(main,'h1')),en?/jaw pain/i:/dolor de mandíbula/i);
  const words=treatmentWordCount(tree);wordCounts.push([route,words]);assert.ok(words>=800&&words<=1200,`${label} main copy: ${words} words (expected 800–1200)`);
  const procedure=schemas.find(s=>s['@type']==='MedicalProcedure');assert.ok(procedure,label+' procedure');assert.equal(procedure.procedureType,'https://schema.org/SurgicalProcedure');assert.equal(procedure['@id'],absolute(route+'#procedure'));
  const medical=schemas.find(s=>s['@type']==='MedicalWebPage');assert.ok(medical,label+' MedicalWebPage');
  assert.equal(medical.url,absolute(route));assert.equal(medical.mainEntity['@id'],procedure['@id']);
  assert.equal(medical.lastReviewed,querySelector(main,'.medical-review time').attributes.datetime);
  assert.deepEqual(medical.reviewedBy.map(p=>p['@id']),clinic.employee.map(p=>p['@id']));
  for(const reviewer of medical.reviewedBy)assert.ok(textOf(querySelector(main,'.medical-review')).includes(reviewer.name));
  assert.ok(!['¿Qué es?','What is it?'].includes(textOf(querySelector(main,'.treatment-section h2'))));
  assert.equal(ogMeta.width,1200);assert.equal(ogMeta.height,630);
  if(!en){assert.ok(!treatmentOgImages.has(og),label+' distinct treatment OG');treatmentOgImages.add(og);}
  const faq=schemas.find(s=>s['@type']==='FAQPage');assert.ok(faq.mainEntity.length>=6&&faq.mainEntity.length<=8,label+' FAQ count');assert.equal(faq.inLanguage,en?'en':'es-EC');
  const visibleFaq=querySelectorAll(main,'.faq__item').map(item=>[textOf(querySelector(item,'h3')),textOf(querySelector(item,'p'))]);
  assert.deepEqual(visibleFaq,faq.mainEntity.map(q=>[q.name,q.acceptedAnswer.text]),label+' exact FAQ schema parity');
  const sources=querySelectorAll(main,'.clinical-sources a');assert.ok(sources.length>=3&&sources.length<=5,label+' sources');
  for(const source of sources){assert.ok(textOf(source).length>0,label+' source label');assert.match(source.attributes.href,/^https:\/\//);assert.ok(source.attributes.rel.split(/\s+/).includes('noopener'));}
  assert.match(html,en?/Reviewed by/:/Contenido revisado por/,label+' reviewed-by line');
  for(const slug of ['dra-cinthya-quisiguina','dr-freddy-vivero'])assert.ok(querySelector(main,`a[href="${en?'/en/specialists/':'/especialistas/'}${slug}/"]`),label+' surgeon link');
  assert.ok(querySelector(main,`a[href="${localPath('/contacto/',en?'en':'es')}"]`),label+' contact link');
  const other=pageData.get(pairFor(route)[en?0:1]);const otherTree=parse(other.html);
  assert.deepEqual(sources.map(n=>n.attributes.href),querySelectorAll(querySelector(otherTree,'main'),'.clinical-sources a').map(n=>n.attributes.href),label+' source URL parity');
 }
 if(/^\/(en\/specialists|especialistas)\/(dra-|dr-)/.test(route)){
  const person=schemas.find(s=>s['@type']==='Person');assert.ok(person,label+' person');

  assert.match(person.image,/^https:\/\//);assert.ok(existsSync(join('dist',new URL(person.image).pathname)));
  assert.match(person.image,route.includes('dra-')?/dra-quisiguina/:/dr-vivero/);
  assert.equal(querySelector(head,'meta[property="og:image"]').attributes.content,person.image,label+' doctor OG portrait');
  assert.equal(querySelector(head,'meta[name="twitter:image"]').attributes.content,person.image,label+' doctor Twitter portrait');
  assert.equal(querySelector(head,'meta[property="og:image:width"]').attributes.content,'1200');
  assert.equal(querySelector(head,'meta[property="og:image:height"]').attributes.content,'1500');
  const key=route.includes('dra-')?'cinthya':'freddy';const original=profiles[key];
  assert.equal(person['@id'],absolute(localPath(route,'es')+'#person'));assert.equal(person.worksFor['@id'],clinic['@id']);
  assert.equal(person.name,original.name.replace(/^(Dra?\.) /,''));
  assert.equal(person.url,absolute(localPath(route,'es')));assert.equal(person.honorificPrefix,key==='cinthya'?'Dra.':'Dr.');
  assert.deepEqual(person.knowsLanguage,['es','en']);assert.ok(!('memberOf' in person),label+' certification is not membership');
  const certification=person.hasCredential.find(c=>c.credentialCategory==='certification');
  assert.ok(certification,label+' board credential');assert.equal(certification['@type'],'EducationalOccupationalCredential');
  assert.equal(certification.recognizedBy['@type'],'Organization');assert.equal(certification.recognizedBy.name,original.certification.council);
  assert.equal(certification.identifier,key==='cinthya'?'1345':'1354');
  assert.equal(certification.validFrom,key==='freddy'?'2026-04-30':undefined);assert.equal(certification.validUntil,key==='freddy'?'2031-04-29':undefined);
  assert.match(textOf(main),en?/AI-generated portrait based on real photographs/:/Retrato generado con IA a partir de fotografías reales/);
  assert.match(textOf(main),en?/Consultations in Spanish and English/:/Consultas en español e inglés/);assert.deepEqual(person.hasCredential.map(c=>c.name),original.credentials,label+' unchanged credentials');
  assert.deepEqual(person.sameAs,[original.orcid,...(original.linkedin?[original.linkedin]:[])]);
  assert.ok(!('inLanguage' in person));assert.equal(person.knowsAbout.length,10);
  for(const [name,journal,doi] of original.publications){assert.ok(html.includes(name),label+' publication title');assert.ok(html.includes(journal),label+' journal');assert.ok(html.includes(`https://doi.org/${doi}`),label+' DOI');}
  if(en){assert.equal(person.jobTitle,'Oral and maxillofacial surgeon');assert.match(textOf(main),/Consultations in Spanish and English/);}
  else {assert.deepEqual(person.knowsAbout,treatments.map(t=>t[1]));assert.match(title,/cirujan[ao] maxilofacial \| Quito$/);}
 }
 if(route==='/especialistas/'||route==='/en/specialists/')assert.notEqual(textOf(querySelector(main,'h1')),textOf(querySelector(parse(pageData.get(en?'/en/':'/').html),'h1')),label+' distinct specialists H1');
 if(route==='/preguntas-frecuentes/'||route==='/en/faq/'){
  const items=querySelectorAll(main,'.faq__item');assert.equal(items.length,9,label+' nine useful FAQs');
  for(const item of items)assert.ok(querySelector(item,'a[href]'),label+' contextual answer link');
  const faq=schemas.find(s=>s['@type']==='FAQPage');assert.equal(faq.mainEntity.length,items.length);
 }
 for(const faq of schemas.filter(s=>s['@type']==='FAQPage')){
  const visibleFaq=querySelectorAll(main,'.faq__item').map(item=>[textOf(querySelector(item,'h3')),textOf(querySelector(item,'p'))]);
  assert.deepEqual(visibleFaq,faq.mainEntity.map(q=>[q.name,q.acceptedAnswer.text]),label+' FAQ visible/schema parity');
  for(const item of querySelectorAll(main,'.faq__item')){
   const words=textOf(querySelector(item,'p')).split(/\s+/u).filter(w=>/[\p{L}\p{N}]/u.test(w)).length;
   assert.ok(words>=60&&words<=90,label+' FAQ answer length '+words+': '+textOf(querySelector(item,'h3')));
   const links=querySelectorAll(item,'a');assert.ok(links.length,label+' answer context link');
   for(const a of links)assert.notEqual(a.attributes.href,localPath('/tratamientos/',en?'en':'es'),label+' FAQ links specific treatment');
  }
 }
 if(route==='/contacto/'||route==='/en/contact/'){
  const map=querySelector(main,'.map-facade a[href]');assert.equal(map.attributes.href,site.map);assert.ok(querySelector(map,'svg,img'),label+' static map facade');
  assert.equal(querySelectorAll(main,'iframe').length,0,label+' no eager map iframe');
  const directions=querySelector(main,'[data-landmarks][data-assumed]');assert.ok(directions,label+' assumed landmarks block');
  for(const landmark of [...site.landmarks,site.plusCode])assert.ok(textOf(directions).includes(landmark),label+' landmark '+landmark);
  assert.match(html,/TODO\(client\): confirmar referencias y parqueo/);
 }
 // Both the compact mobile link and the full-screen menu/desktop link point to the pair.
 const switchers=querySelectorAll(tree,'header a.language-switch');assert.equal(switchers.length,2,label+' language switchers');
 for(const link of switchers){assert.equal(link.attributes.href,pairFor(route)[en?0:1]);assert.equal(link.attributes.lang,en?'es-EC':'en');assert.equal(link.attributes.hreflang,en?'es-EC':'en');assert.ok(link.attributes['aria-label']);}
 for(const link of querySelectorAll(tree,'a[href]')){
  const href=link.attributes.href;
  if(href.startsWith(site.whatsapp)){
   const message=new URL(decodeHTML(href)).searchParams.get('text');assert.ok(message.startsWith(en?'Hello,':'Hola,'),label+' WhatsApp locale');
   if(isTreatment)assert.ok(message.includes(schemas.find(s=>s['@type']==='MedicalProcedure').name.toLowerCase()),label+' WhatsApp treatment');
  }
  if(href.startsWith('tel:'))assert.equal(href,site.tel,label+' phone unchanged');
 }
 for(const m of html.matchAll(/(?:src|href)="(\/[^"#?]*)/g)){
  const url=decodeURIComponent(m[1]);const target=join('dist',url);assert.ok(existsSync(target)||existsSync(join(target,'index.html'))||existsSync(target+'.html'),label+' missing local URL '+url);
 }
 if(privateData)assert.doesNotMatch(html,privateData,label+' private CV data');
 if(en){
  const ui=normalize(uiText(tree))+' '+[...querySelectorAll(tree,'[aria-label]'),...querySelectorAll(tree,'img[alt]')].map(n=>(n.attributes['aria-label']||'')+' '+(n.attributes.alt||'')).join(' ');
  assert.doesNotMatch(ui,/\b(Agendar|Tratamientos|Inicio|Saltar al contenido|Llamar|Solicitar una cita|Cómo llegar|Selecciona un motivo|Deja este campo vacío)\b/u,label+' Spanish UI residue');
 }
 if(['/','/en/','/contacto/','/en/contact/'].includes(route)){
  const form=querySelector(tree,'form[data-booking]');assert.ok(form,label+' booking form');assert.equal(form.attributes.method,'POST');assert.equal(form.attributes.action,site.form);
  const hidden=name=>querySelector(form,`input[name="${name}"]`).attributes.value;
  assert.equal(hidden('_next'),absolute(en?'/en/thank-you/':'/gracias/'));assert.equal(hidden('_captcha'),'false');const honey=querySelector(form,'input[name="_honey"]');assert.ok(honey);
  assert.equal(honey.attributes.tabindex,'-1');assert.equal(honey.attributes['aria-hidden'],'true');
  assert.equal(querySelector(form,'.honey').attributes['aria-hidden'],'true');
  assert.equal(querySelector(form,'.honey label').attributes['aria-hidden'],'true');
  for(const error of querySelectorAll(form,'.field__error'))assert.equal(error.attributes.role,'alert');
  assert.equal(hidden('_subject'),en?'New appointment request — Entre Máxilos':'Nueva solicitud de cita — Entre Máxilos');
  assert.ok(querySelector(form,'input[type="checkbox"][required]'));assert.ok(querySelector(form,'textarea[maxlength="500"]'));assert.equal(querySelector(form,'.privacy-link').attributes.href,en?'/en/privacy-policy/':'/politica-de-privacidad/');
  const options=querySelectorAll(form,'select[name="motivo"] option').map(textOf);
  for(const [slug,name] of treatments){const serviceTree=parse(pageData.get(localPath(`/tratamientos/${slug}/`,en?'en':'es')).html);const serviceSchema=querySelectorAll(serviceTree,'script[type="application/ld+json"]').map(n=>JSON.parse(n.children.map(c=>c.value||'').join(''))).find(s=>s['@type']==='MedicalProcedure');assert.ok(options.includes(en?serviceSchema.name:name),label+' treatment select '+slug);}
  if(en)assert.match(textOf(route==='/en/'?tree:main),/Consultations in Spanish and English/); // home: said in the closing booking block
  if(route==='/'||route==='/en/')assert.ok(querySelector(main,'#tratamientos'),'shared home CSS hook');
 }
 if(excludedFromSitemap(route))assert.equal(querySelector(head,'meta[name="robots"]').attributes.content,'noindex, follow');
}
const sitemap=readFileSync('dist/sitemap-0.xml','utf8');assert.equal(sitemap,readFileSync('dist/sitemap.xml','utf8'));assert.match(sitemap,/xmlns:xhtml="http:\/\/www.w3.org\/1999\/xhtml"/);
const xml=parse(sitemap);const urls=querySelectorAll(xml,'url');assert.equal(urls.length,44,'sitemap omits thank-you and 404 in both languages');
for(const [es,en] of routePairs)for(const route of [es,en]){
 const entry=urls.find(n=>textOf(querySelector(n,'loc'))===absolute(route));
 if(excludedFromSitemap(route)){assert.ok(!entry,'excluded sitemap '+route);continue;}
 assert.ok(entry,'sitemap route '+route);
 assert.match(textOf(querySelector(entry,'lastmod')),/^\d{4}-\d{2}-\d{2}/,'sitemap build date');
 assert.deepEqual(entry.children.filter(n=>n.name==='xhtml:link').map(n=>[n.attributes.hreflang,n.attributes.href]),alternatesFor(route).map(a=>[a.lang,absolute(a.path)]),'sitemap alternates '+route);
}
assert.equal(wordCounts.length,20,'twenty treatment pages');
for(const locale of ['es','en'])for(const [slug] of treatments){
 const url=localPath(`/tratamientos/${slug}/`,locale);
 for(const page of ['/','/tratamientos/','/contacto/'].map(p=>localPath(p,locale)))assert.ok(pageData.get(page).html.includes(`href="${url}"`),page+' discovers '+url);
 assert.ok(readFileSync('dist/llms.txt','utf8').includes(url),'llms treatment '+url);
 const incoming=wordCounts.filter(([p])=>p!==url&&p.startsWith('/en/')===(locale==='en')).some(([p])=>querySelectorAll(querySelector(parse(pageData.get(p).html),'main'),'.related a').some(a=>a.attributes.href===url));assert.ok(incoming,'related treatment link to '+url);
}
for(const pair of routePairs)for(const route of pair)if(route.includes('/blog/'))assert.ok(readFileSync('dist/llms.txt','utf8').includes(absolute(route)),'llms blog URL '+route);
const llms=readFileSync('dist/llms.txt','utf8');
 assert.ok(!existsSync('dist/og.png'),'unused public og.png removed');
 for(const d of Object.values(profiles)){assert.ok(llms.includes(d.certification.council));assert.ok(llms.includes(d.certification.identifier));}
assert.doesNotMatch(llms,/Dominio provisional|provisional domain/i);
for(const pair of routePairs)for(const route of pair){
 if(excludedFromSitemap(route)){assert.ok(!llms.includes(absolute(route)),'no noindex llms URL '+route);continue;}
 const title=textOf(querySelector(parse(pageData.get(route).html),'title'));
 assert.ok(llms.includes(`[${title}](${absolute(route)})`),'llms actual title '+route);
}
assert.equal(articleWordCounts.length,6,'six article pages');
for(const [route,words] of articleWordCounts)console.log(`${route}: ${words} words of main article copy`);
for(const p of ['favicon.svg','favicon.ico','apple-touch-icon.png','icons/icon-192.png','icons/icon-512.png','logo.svg','logo-white.svg','logo-mark.svg','site.webmanifest','robots.txt','llms.txt','logo-512.png','_headers'])assert.ok(existsSync(join('dist',p)),p);
for(const path of files.filter(p=>p.startsWith('dist/assets/')&&p.endsWith('.js'))){
 const js=readFileSync(path,'utf8').replace(/\/\*[\s\S]*?\*\//g,'').replace(/^\s*\/\/.*$/gm,'');for(const [,dep] of js.matchAll(/import\s+(?:[^;\n]*?\s+from\s+)?['"](\.[^'"]+)['"]/g))assert.ok(existsSync(resolve(path,'..',dep)),path+' missing module '+dep);
}
for(const [path,words] of wordCounts)console.log(`${path}: ${words} words of main treatment copy`);
const headers=readFileSync('dist/_headers','utf8');
const cacheRules=[...headers.matchAll(/^(\/\S*)\n((?:[ \t]+[^\n]*\n?)*)/gm)].map(([,path,body])=>({path,body,pattern:new RegExp('^'+path.split('*').map(p=>p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*')+'$')}));
for(const [url,expected] of [['/','max-age=0, must-revalidate'],['/contacto/','max-age=0, must-revalidate'],['/en/treatments/orthognathic-surgery/','max-age=0, must-revalidate'],['/404.html','max-age=0, must-revalidate'],['/_astro/image.avif','public, max-age=31536000, immutable'],['/assets/system.css','public, max-age=86400']]){
 const values=cacheRules.filter(rule=>rule.pattern.test(url)).flatMap(rule=>[...rule.body.matchAll(/Cache-Control: ([^\n]+)/g)].map(m=>m[1]));
 assert.deepEqual(values,[expected],'one unambiguous Cache-Control for '+url);
}
assert.match(headers,/connect-src 'self' https:\/\/formsubmit.co/,'CSP allows inline form fetch');
assert.match(headers,/form-action 'self' https:\/\/formsubmit.co/,'CSP allows native form POST');
console.log(`Verified ${pages.length} pages: reciprocal hreflang, canonical, locale metadata, English UI, shared entity IDs, credentials, exact FAQ parity, 800–1200 treatment words, 1000–1500 article words, BlogPosting authors/publisher, blog links and sources, discovery, forms, WhatsApp, sitemap alternates, privacy exclusions, reference-based AI portrait placement, portrait priority and schema/OG image parity.`);
