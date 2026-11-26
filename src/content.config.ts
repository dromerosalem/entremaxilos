import {defineCollection, z} from 'astro:content';
import {glob} from 'astro/loaders';

const articles=defineCollection({
  loader:glob({pattern:'**/*.md',base:'./src/content/articles'}),
  schema:z.object({
    title:z.string().min(1),
    seoTitle:z.string().min(1).max(60),
    description:z.string().min(1).max(155),
    slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    lang:z.enum(['es','en']),
    author:z.enum(['cinthya','freddy']),
    reviewed:z.literal('2026-11'),
    treatment:z.enum(['extraccion-de-cordales','cirugia-ortognatica','trauma-facial-fracturas']),
    translationKey:z.string().min(1),
    sources:z.array(z.object({label:z.string().min(1),url:z.string().url().startsWith('https://')})).min(3).max(5),
  }),
});
export const collections={articles};
