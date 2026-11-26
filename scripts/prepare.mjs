import {writeFile,readFile,mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import sharp from 'sharp';
import {traceLogo} from './trace-logo.mjs';
import {site} from '../src/config/site.ts';
await mkdir('public/icons',{recursive:true});
// The brand photo stays out of the repository; without it, keep the favicon traced earlier.
const icon = existsSync('brand/logo-foto-original.webp') ? await traceLogo() : await readFile('public/favicon.svg','utf8');
await writeFile('public/favicon.svg',icon);
for(const size of [180,192,512])await sharp(Buffer.from(icon)).resize(size,size).png().toFile(size===180?'public/apple-touch-icon.png':`public/icons/icon-${size}.png`);
const png=await sharp(Buffer.from(icon)).resize(32,32).png().toBuffer();const header=Buffer.alloc(22);header.writeUInt16LE(1,2);header.writeUInt16LE(1,4);header[6]=32;header[7]=32;header.writeUInt16LE(1,10);header.writeUInt16LE(32,12);header.writeUInt32LE(png.length,14);header.writeUInt32LE(22,18);await writeFile('public/favicon.ico',Buffer.concat([header,png]));
await writeFile('public/site.webmanifest',JSON.stringify({name:site.name,short_name:site.shortName,start_url:'/',display:'standalone',background_color:'#f7f8fb',theme_color:'#1f2f86',icons:[192,512].map(s=>({src:`/icons/icon-${s}.png`,sizes:`${s}x${s}`,type:'image/png'}))},null,2));
await writeFile('public/robots.txt',`User-agent: *\nAllow: /\nSitemap: ${site.domain}/sitemap.xml\n`);
await mkdir('public/images',{recursive:true});
await sharp('public/logo-mark.svg').resize(512,512,{fit:'contain',background:'#ffffff'}).flatten({background:'#ffffff'}).png().toFile('public/logo-512.png');
const shares=[['og','og',1200,630],['og-home','team',1200,630],['entremaxilos-equipo','team',1200,null],['dra-quisiguina','dra-quisiguina',1200,1500],['dr-vivero','dr-vivero',1200,1500],...['orthognathic','trauma','pathology','implants','profile','wisdom','atm','cleft','graft','infection'].map(name=>['og-'+name,name,1200,630])];
for(const [file,source,width,height] of shares){
 const limit=file==='entremaxilos-equipo'?250000:200000;
 let buffer;
 for(const quality of [82,76,68,60]){
  buffer=await sharp(`src/assets/img/${source}.png`).resize(width,height,{fit:'cover',position:'north'}).jpeg({quality,mozjpeg:true}).toBuffer();
  if(buffer.length<limit)break;
 }
 if(buffer.length>=limit)throw new Error(`Share image exceeds byte budget: ${file}`);
 await writeFile(`public/images/${file}.jpg`,buffer);
}
