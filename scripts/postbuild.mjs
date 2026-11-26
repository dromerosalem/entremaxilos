import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';
await copyFile('dist/sitemap-0.xml','dist/sitemap.xml');
// Astro reserves 404.html for host fallback; also serve the paired trailing-slash URL.
await mkdir('dist/404',{recursive:true});
await copyFile('dist/404.html','dist/404/index.html');

// Read built metadata so llms.txt always uses the actual translated page titles.
import {parse,TEXT_NODE} from 'ultrahtml';
import {querySelector} from 'ultrahtml/selector';
import {decodeHTML} from 'entities';
import {routePairs,excludedFromSitemap} from '../src/data/routes.mjs';
import {site,doctors,profiles} from '../src/config/site.ts';
const text=node=>node.type===TEXT_NODE?decodeHTML(node.value):(node.children||[]).map(text).join('');
const pages=await Promise.all(routePairs.filter(([es])=>!excludedFromSitemap(es)).map(async pair=>Promise.all(pair.map(async route=>{
 const tree=parse(await readFile(`dist${route}index.html`,'utf8'));
 return `- [${text(querySelector(tree,'title'))}](${new URL(route,site.domain).href}): ${decodeHTML(querySelector(tree,'meta[name="description"]').attributes.content)}`;
}))));
const llms=`# ${site.name}

> Cirugía oral y maxilofacial en ${site.city}, ${site.country}.

${doctors.cinthya.short} y ${doctors.freddy.short}: especialistas formados en la UNAM y certificados por el Consejo Mexicano de Cirugía Oral y Maxilofacial. Cada caso requiere valoración individual.
${Object.values(profiles).map(d=>`${d.short}: ${d.certification.council}, N.º ${d.certification.identifier}, Libro ${d.certification.book}, Foja ${d.certification.folio}.`).join('\n')}
Vigencia del certificado del Dr. Freddy Vivero: 2026-04-30 a 2031-04-29.

Dirección: ${site.address}.
Horario: ${site.hours}.
Teléfono: ${site.phone}. Correo: ${site.email}.
Se aceptan urgencias por fracturas e infecciones. Si tienes dificultad para respirar, pérdida de conciencia o cambios de visión tras un golpe, acude inmediatamente a emergencias sin esperar un mensaje.

## Páginas en español
${pages.map(pair=>pair[0]).join('\n')}

## English pages
Oral and maxillofacial surgery in ${site.city}, ${site.country}. Consultations in Spanish and English. Every case requires an individual assessment.
${Object.values(profiles).map(d=>`${d.short}: certified by ${d.certification.council}, N.º ${d.certification.identifier}, Libro ${d.certification.book}, Foja ${d.certification.folio}.`).join('\n')}
Dr. Freddy Vivero’s certificate is valid from 2026-04-30 to 2031-04-29. For difficulty breathing, loss of consciousness or vision changes after an injury, seek immediate emergency care. Do not wait for a message.

${pages.map(pair=>pair[1]).join('\n')}
`;
await writeFile('dist/llms.txt',llms);
await writeFile('public/llms.txt',llms);
