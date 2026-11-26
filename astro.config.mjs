import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { alternatesFor, excludedFromSitemap } from './src/data/routes.mjs';
import { site } from './src/config/site.ts';
// Inline only the site's CSS bundle (<32 KB); other assets keep Vite's default threshold.
export default defineConfig({site:site.domain,output:'static',trailingSlash:'always',build:{format:'directory',inlineStylesheets:'auto'},vite:{build:{assetsInlineLimit:(file,content)=>file.endsWith('.css')?content.byteLength<32768:undefined}},i18n:{defaultLocale:'es',locales:['es','en'],routing:{prefixDefaultLocale:false}},integrations:[sitemap({filter:url=>!excludedFromSitemap(new URL(url).pathname),serialize:item=>({...item,lastmod:new Date().toISOString().slice(0,10),links:alternatesFor(new URL(item.url).pathname).map(a=>({lang:a.lang,url:new URL(a.path,site.domain).href}))})})]});
