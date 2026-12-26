// /llms.txt: a plain summary of the studio and every case study, for AI assistants (llmstxt.org)
import { getProjects, getSettings } from '../lib/cms';
export async function GET({ site }: { site: URL }){
  const { email } = await getSettings();
  const strip = (s: string) => (s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const projects = (await getProjects()).filter(p => p.hasCase);
  const soon = (await getProjects()).filter(p => p.soon);
  const lines = [
    '# Streetlight',
    '',
    '> Streetlight is an independent design studio in Tel Aviv, run by Matan Ben David, designing products, websites and brands for startups, enterprises, nonprofits and anyone who values high quality design.',
    '',
    'Streetlight is a one-man studio: Matan does the work himself, from the first call to launch day, with 12 years of designing, directing and building digital products. Services: art direction, product design, websites, branding, motion, illustration, pitch decks and marketing.',
    '',
    `Contact: ${email}`,
    '',
    '## Pages',
    `- [About](${new URL('/about', site)}): who Matan is, services, clients and awards`,
    `- [All projects](${new URL('/work', site)}): every case study, filterable by discipline`,
    '',
    '## Case studies',
    ...projects.map(p => `- [${p.name}](${new URL(`/work/${p.id}`, site)}): ${[p.industry, p.year, p.services.join(', ')].filter(Boolean).join(' · ')}. ${strip(p.about || p.lines.join(' '))}`),
    ...(soon.length ? ['', '## Coming soon', ...soon.map(p => `- ${p.name}${p.industry ? ` (${p.industry})` : ''}${p.about ? `: ${strip(p.about)}` : ''}`)] : []),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
