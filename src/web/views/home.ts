// Dashboard: the first page for everyone. Visitors can pick their city and see upcoming holiday windows and
// nearby airports without an account; live prices and saved trips need sign-in (they use the free search allowance).
import { get } from '../api.ts';
import { fmtDate, h, replace } from '../dom.ts';
import { badge, errorBox, loading, placePicker } from '../components.ts';
import { navigate, session } from '../app.ts';
import { tripsList } from './trips.ts';
import type { Place } from '../../shared/types.ts';

const HOME_KEY = 'tc.home';
export function savedHome(): Place | null { try { return JSON.parse(localStorage.getItem(HOME_KEY) ?? 'null'); } catch { return null; } }
export function saveHome(p: Place | null) { try { if (p) localStorage.setItem(HOME_KEY, JSON.stringify(p)); else localStorage.removeItem(HOME_KEY); } catch { /* storage unavailable */ } }

export function windowCard(w: any, extra?: Node | null) {
  return h('li', { class: 'window-card' },
    h('p', { class: 'eyebrow mono' }, `${fmtDate(w.start)} → ${fmtDate(w.end)} · ${w.nights} night${w.nights > 1 ? 's' : ''}`),
    h('h3', null, w.label),
    h('p', { class: 'small' }, w.leaveDays === 0 ? badge('No leave days needed', 'ok') : badge(`${w.leaveDays} leave day${w.leaveDays > 1 ? 's' : ''}`, w.leaveDays <= 1 ? 'info' : 'muted'), w.needsBridgeDay ? ' bridge day' : ''),
    extra ?? null);
}

export async function homeView(root: HTMLElement) {
  const signedIn = !!session.user;
  let home: Place | null = savedHome();
  let prof: any = null;
  if (signedIn) {
    prof = await get('/api/profile').catch(() => null);
    if (prof && !prof.onboardingComplete) { navigate('/welcome'); return; }
    home = prof?.homePlace ?? home;
  }
  const windowsBox = h('div');
  const airportsBox = h('div');
  const showFor = async (p: Place | null) => {
    replace(airportsBox); replace(windowsBox);
    if (!p) return;
    const aps = p.kind === 'airport' ? [{ iata: p.iata, name: p.name }] : p.airports ?? [];
    replace(airportsBox, aps.length
      ? h('p', { class: 'small' }, 'Nearby airports: ', ...aps.map((a: any) => h('span', { class: 'chip mono' }, a.iata)), h('span', { class: 'muted' }, ' · Searches can include other airports within 150 km.'))
      : h('p', { class: 'small muted' }, 'No airport found near this place — try the nearest big city.'));
    if (!p.countryCode) return;
    replace(windowsBox, loading('Finding your next long weekends…'));
    try {
      const w = await get(`/api/public/windows?country=${p.countryCode}&months=6`);
      replace(windowsBox,
        h('h2', null, 'Best dates to get away'),
        h('p', { class: 'small muted' }, w.note, w.source ? [' Source: ', h('a', { href: w.source.url, target: '_blank', rel: 'noopener' }, w.source.name), '.'] : ''),
        h('ul', { class: 'window-grid' }, ...w.windows.slice(0, 8).map((x: any) => windowCard(x,
          h('a', { class: 'button small primary', href: `/ideas?window=${x.id}` }, signedIn ? 'Find trips for these dates' : 'See prices (sign in)')))));
    } catch (e) { replace(windowsBox, errorBox(e, () => showFor(p))); }
  };

  const picker = placePicker({ label: 'Where do you start from?', value: home, allowLocate: true, placeholder: 'Your city', onChange: (p) => { home = p; saveHome(p); void showFor(p); } });
  const hero = h('section', { class: 'hero travel-hero' },
    h('div', { class: 'hero-copy' },
      h('p', { class: 'eyebrow' }, 'Travel Compass'),
      h('h1', null, signedIn ? `Where next, ${session.user!.displayName.split(' ')[0]}?` : 'A little further. ', signedIn ? null : h('em', null, 'A little more you.')),
      h('p', { class: 'lede' }, 'Find your way across Europe. Compare the journey, discover what’s in season and make room for the places you’ll love.'),
      h('div', { class: 'actions' },
        h('a', { class: 'button primary', href: '/trips/new' }, 'Plan your trip'),
        h('a', { class: 'button secondary', href: '/ideas' }, 'Find inspiration'))),
    h('div', { class: 'hero-scene' }, h('img', { src: '/images/prague-sunset.jpg', alt: 'Charles Bridge and Prague’s riverside skyline at sunset', width: 1800, height: 869, fetchpriority: 'high' }),
      h('span', { class: 'scene-caption' }, 'Charles Bridge · Prague')));

  const originPanel = h('section', { class: 'origin-panel panel' },
    h('div', { class: 'origin-heading' }, h('h2', null, 'Every good trip starts somewhere.'), h('p', { class: 'muted small' }, 'Choose your home city for nearby airports and the best dates to get away.')),
    h('div', { class: 'origin-fields' }, picker, airportsBox));

  const featured = h('section', { class: 'featured-trip' },
    h('div', { class: 'featured-photo' }, h('img', { src: '/images/prague-sunset.jpg', alt: 'Prague’s historic bridges over the Vltava River', loading: 'lazy', width: 1800, height: 869 })),
    h('div', { class: 'featured-copy' }, h('p', { class: 'eyebrow' }, 'A European road trip'), h('h2', null, 'Brussels to Prague, your way.'),
      h('p', null, 'Collect a car in Brussels. Follow the road to cobbled lanes, riverside walks and vegetarian dining in Prague.'),
      h('div', { class: 'trip-highlights' }, h('span', null, 'Rental pickup & return'), h('span', null, 'Seasonal visits'), h('span', null, 'Editable itinerary')),
      h('a', { class: 'button primary', href: '/trips/new?example=prague-rental' }, 'Plan this road trip')));

  const how = h('section', { class: 'how-section' }, h('div', { class: 'section-intro' }, h('h2', null, 'From “where next?” to ready to go.'), h('a', { href: '/help' }, 'How to use Travel Compass')),
    h('div', { class: 'how-grid' },
      h('article', null, h('h3', null, 'Choose your way'), h('p', null, 'Compare driving, rental cars, trains, coaches and flights for your dates.')),
      h('article', null, h('h3', null, 'Make it yours'), h('p', null, 'Find seasonal sights and vegetarian places, then shape each day around your pace.')),
      h('article', null, h('h3', null, 'Travel with a plan'), h('p', null, 'Keep your route, itinerary and saved details together. Check live prices with providers.'))));

  const trips = h('div');
  replace(root, h('div', { class: 'page dashboard' }, hero, originPanel, featured, windowsBox, signedIn ? trips : null, how, h('footer', { class: 'site-footer' }, h('span', null, 'Travel Compass · A trip that feels like you.'), h('a', { href: 'https://unsplash.com/photos/charles-bridge-in-prague-at-sunset-JpEVlNJ1ZHY', target: '_blank', rel: 'noopener noreferrer' }, 'Photography by Reza Madani / Unsplash'))));
  void showFor(home);
  if (signedIn) {
    replace(trips, loading());
    try {
      const [list, latest] = await Promise.all([get('/api/trips'), get('/api/ideas/latest').catch(() => null)]);
      replace(trips,
        latest?.result?.ideas?.length ? h('section', { class: 'panel' }, h('div', { class: 'page-head' }, h('h2', null, 'Your latest trip ideas'), h('a', { href: `/ideas?id=${latest.id}` }, 'Open')),
          h('p', { class: 'small muted' }, `${latest.result.ideas.length} ideas from ${latest.params.origin?.name ?? 'home'} · ${new Date(latest.createdAt).toLocaleDateString()}`)) : null,
        h('div', { class: 'page-head' }, h('h2', null, 'Your trips'), h('a', { class: 'button small primary', href: '/trips/new' }, 'Plan a trip')),
        tripsList(list));
    } catch (e) { replace(trips, errorBox(e)); }
  }
}
