// The only ES ↔ EN URL map; consumed by HTML, navigation and the sitemap.
export const routePairs = [
  ['/', '/en/'],
  ['/especialistas/', '/en/specialists/'],
  ['/especialistas/dra-cinthya-quisiguina/', '/en/specialists/dra-cinthya-quisiguina/'],
  ['/especialistas/dr-freddy-vivero/', '/en/specialists/dr-freddy-vivero/'],
  ['/tratamientos/', '/en/treatments/'],
  ['/tratamientos/cirugia-ortognatica/', '/en/treatments/orthognathic-surgery/'],
  ['/tratamientos/trauma-facial-fracturas/', '/en/treatments/facial-trauma-and-fractures/'],
  ['/tratamientos/quistes-y-tumores-maxilares/', '/en/treatments/jaw-cysts-and-tumors/'],
  ['/tratamientos/implantes-dentales-y-cigomaticos/', '/en/treatments/dental-and-zygomatic-implants/'],
  ['/tratamientos/mentoplastia-perfilamiento-facial/', '/en/treatments/chin-surgery-and-facial-contouring/'],
  ['/tratamientos/extraccion-de-cordales/', '/en/treatments/wisdom-teeth-removal/'],
  ['/tratamientos/trastornos-atm-dolor-de-mandibula/', '/en/treatments/tmj-disorders-jaw-pain/'],
  ['/tratamientos/labio-leporino-y-paladar-hendido/', '/en/treatments/cleft-lip-and-palate/'],
  ['/tratamientos/injertos-oseos-y-elevacion-de-seno/', '/en/treatments/bone-grafts-and-sinus-lift/'],
  ['/tratamientos/infecciones-faciales-graves/', '/en/treatments/severe-facial-infections/'],
  ['/preguntas-frecuentes/', '/en/faq/'],
  ['/contacto/', '/en/contact/'],
  ['/blog/', '/en/blog/'],
  ['/blog/recuperacion-extraccion-cordales/', '/en/blog/wisdom-teeth-removal-recovery/'],
  ['/blog/cirugia-ortognatica-o-solo-ortodoncia/', '/en/blog/jaw-surgery-or-braces-alone/'],
  ['/blog/golpe-en-la-cara-fractura-que-hacer/', '/en/blog/facial-injury-broken-bone-what-to-do/'],
  ['/politica-de-privacidad/', '/en/privacy-policy/'],
  ['/gracias/', '/en/thank-you/'],
  ['/404/', '/en/404/'],
];
export const normalizePath = path => path.endsWith('/') ? path : `${path}/`;
export const localeFor = path => normalizePath(path).startsWith('/en/') ? 'en' : 'es';
export const pairFor = path => routePairs.find(pair => pair.includes(normalizePath(path)));
export const localPath = (path, locale = 'es') => pairFor(path)?.[locale === 'en' ? 1 : 0] ?? path;
export const alternatesFor = path => {
  const pair = pairFor(path);
  return pair ? [{lang:'es-EC',path:pair[0]},{lang:'en',path:pair[1]},{lang:'x-default',path:pair[0]}] : [{lang:localeFor(path)==='en'?'en':'es-EC',path:normalizePath(path)}];
};
export const excludedFromSitemap = path => ['/gracias/','/404/','/en/thank-you/','/en/404/'].includes(normalizePath(path));
