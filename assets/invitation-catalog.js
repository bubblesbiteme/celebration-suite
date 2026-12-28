import {formal} from './invitation-formal.js';
import {party} from './invitation-party.js';

// IDs are persisted with the event. Keep them stable even if display names change.
const collections = [
  ['wedding','Wedding'],
  ['engagement','Engagement'],
  ['bridal','Bridal shower'],
  ['birthday','Birthday'],
  ['kids','Kids’ birthday'],
  ['baby','Baby shower'],
  ['reveal','Gender reveal'],
  ['corporate','Corporate'],
  ['gala','Gala & fundraiser'],
  ['holiday','Holiday'],
  ['graduation','Graduation'],
  ['anniversary','Anniversary'],
  ['retirement','Retirement'],
  ['quince','Quinceañera & sweet sixteen'],
  ['social','Party & social'],
  ['general','Other celebrations']
];
export const categories = collections.map(([id,name])=>({id,name}));

// Free-text types can come from imported bookings. The suggestion is never
// saved automatically, and every host can browse every collection.
export function categoryFor(type) {
  const value = String(type || '').toLowerCase().replace(/[_-]/g, ' ');
  const matches = [
    ['reveal',/reveal/],['bridal',/bridal|wedding shower/],['engagement',/engag/],
    ['quince',/quince|sweet\s*(16|sixteen)/],['anniversary',/anniversar|vow renewal/],
    ['kids',/kids?|child|first birthday|1st birthday/],['baby',/baby|sprinkle/],
    ['birthday',/birthday|bday/],['retirement',/retir/],['graduation',/graduat|commencement/],
    ['gala',/gala|fundrais|benefit|charity/],['holiday',/holiday|christmas|halloween|new year|thanksgiving|hanukkah/],
    ['social',/bachelorette|bachelor|cocktail/],['wedding',/wedding|elopement|reception|nuptial|marriage/],
    ['corporate',/corporate|conference|business|retreat|seminar|meeting/],['social',/party|social|reunion|brunch|dinner|barbecue|picnic/]
  ];
  return matches.find(([,pattern])=>pattern.test(value))?.[0] || 'general';
}

// These suffixes identify previously saved designs, independent of their artwork.
const keys = ['arch','bloom','deco','modern','ribbon','wave','press','stars','post','line','tile','fete'];
const illustrations = {...formal,...party};
const catalog = new Map();
for (const [category,label] of collections) {
  illustrations[category].forEach(([name,heading,colors,composition,font,artwork],variant)=>{
    const [paper,ink,accent,detail] = colors.split(' ').map(v=>'#'+v);
    const id = category+'-'+keys[variant];
    catalog.set(id, Object.freeze({id,name,category,label,heading,variant,composition,font,artwork,paper,ink,accent,detail}));
  });
}
export function getTemplate(id) { return catalog.get(id) || null; }
export function templatesFor(category) {
  return keys.map(key=>getTemplate(category+'-'+key)).filter(Boolean);
}
