// the phone-size posters of the home page cards (see src/lib/posters.ts)
import { getProjects } from '../../lib/cms';
import { smallPoster } from '../../lib/posters';
export async function getStaticPaths(){
  const list = await Promise.all((await getProjects()).filter(p => p.heroOrder && p.hero?.video && p.hero.poster).map(p => smallPoster(p.hero.poster)));
  return [...new Map(list.filter(m => m.name).map(m => [m.name, m])).values()].map(m => ({ params: { name: m.name }, props: { data: m.data } }));
}
export const GET = ({ props }: any) => new Response(new Uint8Array(props.data), { headers: { 'Content-Type': 'image/webp' } });
