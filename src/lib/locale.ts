import {localeFor, localPath} from '../data/routes.mjs';
import {site, review} from '../config/site';
export const language = (path: string) => {
  const locale = localeFor(path);
  return {locale, en:locale === 'en', text:(es:string,en:string)=>locale==='en'?en:es, path:(url:string)=>localPath(url,locale)};
};
export const reviewEn='Reviewed by Dra. Cinthya Quisiguiña and Dr. Freddy Vivero, oral and maxillofacial surgeons · November 2026';
export const reviewFor = (locale:string) => locale==='en'?reviewEn:review;
export const hoursFor = (locale:string) => locale==='en'?`Monday–Saturday, ${site.openingHours.opens}–${site.openingHours.closes}`:site.hours;
