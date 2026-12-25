// The one place pages get content from: Storyblok when STORYBLOK_TOKEN is set (local .env / Vercel env), else the local JSON in src/content.
import { getCollection } from 'astro:content';
import settingsLocal from '../content/settings.json';
import projectsRaw from '../content/projects.json';
import postsRaw from '../content/posts.json';
import { blocksToHtml } from './post';
import { hasStoryblok, stories, story, richtext, plain } from './storyblok';

const pIdx = new Map(projectsRaw.map((p: any, i: number) => [p.id, i])), postIdx = new Map(postsRaw.map((p: any, i: number) => [p.id, i]));
const num = (v: any) => (v === '' || v == null || isNaN(+v)) ? null : +v;
const md = (s: string) => (s || '').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const asset = (a: any) => a?.filename ? { url: a.filename as string, alt: (a.alt || '') as string, video: /\.(mp4|webm|mov)$/i.test(a.filename) } : null;

// image blocks: slide.block (full · duo · trio · quad) + ratio (16/9 · 1/1 · 1/2) + frames; a frame = files (Storyblok assets, then external
// URLs one per line) on fill colours (comma list: one per item, or one for all). Several items in a frame = a cube carousel.
const blocks = (sl: any) => { if (!sl.block || !(sl.frames || []).length) return {};
  return { b: sl.block, r: sl.ratio || '16/9', f: sl.frames.map((fr: any) => {
    const fills = (fr.fill || '').split(',').map((x: string) => x.trim()).filter(Boolean);
    const srcs = [...(fr.media || []).filter((a: any) => a?.filename).map((a: any) => ({ src: a.filename, alt: a.alt || '' })),
                  ...(fr.urls || '').split('\n').map((u: string) => u.trim()).filter(Boolean).map((u: string) => ({ src: u, alt: '' }))];
    return { items: srcs.map((it: any, k: number) => ({ ...it, bg: fills.length > 1 ? fills[k] : fills[0] })) }; }) }; };

export type Project = { id: string; name: string; industry: string; year: string; disciplines: string[]; lines: string[]; services: string[]; credits?: string[]; awards?: string[]; live: string | null; soon?: boolean;
  hasCase: boolean; heroOrder: number | null; moreOrder: number | null; about: string | null; outcome: { k: string; v: string; u?: string } | null;
  chapters: { key: string; label: string; slides: { t: string; p?: string; cont?: boolean; img?: any; b?: string; r?: string; f?: any[] }[] }[]; hero: any; seo?: { title?: string; description?: string; image?: string } };

export async function getSettings(){
  if (!hasStoryblok) return settingsLocal;
  const c = (await story('settings')).content;
  return { email: c.email, tagline: c.tagline, clients: (c.clients || '').split('\n').map((s: string) => s.trim()).filter(Boolean),
    socials: (c.socials || []).map((s: any) => ({ label: s.label, url: s.url })), reel: c.reel, description: c.default_description, ogImage: c.default_og_image?.filename };
}

const byYear = (a: Project, b: Project) => { const end = (y: string) => +(String(y).split(/[–-]/).pop() || 0), start = (y: string) => +(String(y).split(/[–-]/)[0] || 0);
  const ya = (a as any).sortYear || a.year, yb = (b as any).sortYear || b.year;   // sort_year (optional) places a project in the list without changing the year it shows
  return end(yb) - end(ya) || start(yb) - start(ya); };

export async function getProjects(): Promise<Project[]>{
  if (!hasStoryblok){
    const all = (await getCollection('projects')).map(e => ({ id: e.id, ...e.data, hero: null })) as any[];
    return all.sort((a, b) => byYear(a, b) || pIdx.get(a.id)! - pIdx.get(b.id)!);
  }
  const list = await stories('projects');
  return list.map((s: any, i: number) => { const c = s.content;
    return { id: s.slug, name: c.name, industry: c.industry || '', year: c.year || '', sortYear: c.sort_year || '', disciplines: c.disciplines || [],
      lines: (c.lines || '').split('\n').map((x: string) => x.trim()).filter(Boolean), services: (c.services || '').split(',').map((x: string) => x.trim()).filter(Boolean), credits: (c.credits || '').split('\n').map((x: string) => x.trim()).filter(Boolean), awards: (c.awards || '').split('\n').map((x: string) => x.trim()).filter(Boolean),
      live: c.live && c.live.trim().toLowerCase() !== 'soon' ? c.live : null, soon: (c.live || '').trim().toLowerCase() === 'soon', hasCase: !!c.has_case, heroOrder: num(c.hero_order), moreOrder: num(c.more_order), about: c.about || null,
      outcome: c.outcome_title ? { k: c.outcome_title, v: c.outcome_text || '', u: c.outcome_link || '' } : null,
      chapters: (c.chapters || []).map((ch: any, k: number) => ({ key: 'c' + k, label: ch.label || '', slides: (ch.slides || []).map((sl: any) => ({ t: sl.title || '', p: sl.caption || '', u: sl.link || '', cont: !!sl.continued, img: asset(sl.image), ...blocks(sl) })) })),
      hero: c.hero_video && /\.(jpe?g|png|webp|gif|avif)([?#]|$)/i.test(c.hero_video) ? { url: c.hero_video, alt: '' } : c.hero_video ? { url: c.hero_video, video: true, poster: c.hero_poster || c.hero?.filename || '', alt: '' } : asset(c.hero), seo: { title: c.seo_title, description: c.seo_description, image: c.og_image?.filename }, _i: i } as any;
  }).sort((a: any, b: any) => byYear(a, b) || a._i - b._i);
}

export type Post = { id: string; title: string; topic: string; date: string; read: number; html: string; description: string };
export async function getPosts(): Promise<Post[]>{
  if (!hasStoryblok){
    return (await getCollection('posts')).map(e => { const d: any = e.data; const first = d.blocks.find((b: any) => b.p);
      return { id: e.id, title: d.title, topic: d.topic, date: d.date, read: d.read, html: blocksToHtml(d.blocks), description: first ? first.p.replace(/\*\*/g, '').slice(0, 155) : d.title }; })
      .sort((a, b) => postIdx.get(a.id)! - postIdx.get(b.id)!);
  }
  return (await stories('posts')).map((s: any) => { const c = s.content;
    return { id: s.slug, title: c.title, topic: c.topic || '', date: c.date || '', read: +c.read || 1, html: richtext(c.body), description: c.seo_description || plain(c.body).slice(0, 155) }; });
}

export async function getTestimonials(){
  if (!hasStoryblok) return (await getCollection('testimonials')).map(e => ({ id: e.id, ...e.data })).sort((a: any, b: any) => a.order - b.order);
  return (await stories('testimonials')).map((s: any) => { const c = s.content;
    return { id: s.slug, order: +c.order || 0, ini: c.initials || '', name: c.name, role: c.role || '', proj: c.project || '', photo: c.photo || '', short: md(c.short), full: md(c.full) }; })
    .sort((a: any, b: any) => a.order - b.order);
}
