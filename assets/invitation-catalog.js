// IDs are persisted with the event. Keep them stable even if display names change.
const collections = [
  ['wedding','Wedding','A wedding celebration','Sage','fffaf1 28483b 9c7537 dce8da'],
  ['engagement','Engagement','We’re engaged','Rose','fff4f0 632d3a b26e53 f6d8cb'],
  ['bridal','Bridal shower','A shower of love','Peony','fff5f7 782e52 b66088 f6d6e6'],
  ['birthday','Birthday','A birthday celebration','Coral','ffefe4 782c27 d35b3c ffd5bc'],
  ['kids','Kids’ birthday','It’s party time','Sky','e9f7ff 233d70 327ca5 bce9f3'],
  ['baby','Baby shower','A little one is on the way','Buttercup','fff8dc 52482c bf7e25 ffe6a6'],
  ['reveal','Gender reveal','The big reveal','Lilac','f7f2ff 573268 9766bd e0d5fa'],
  ['corporate','Corporate','You’re invited','Cobalt','eef4ff 172f5d 3966b2 d0e1ff'],
  ['gala','Gala & fundraiser','An invitation to celebrate','Champagne','fff7e8 48301f a77736 eddebb'],
  ['holiday','Holiday','Celebrate the season','Evergreen','f6f7e8 16483b a83e37 dce6cc'],
  ['graduation','Graduation','A graduation celebration','Oxford','f0f2ff 202d56 986b29 d6def3'],
  ['anniversary','Anniversary','An anniversary celebration','Blush','fff2ef 682b39 c08151 fad8cc'],
  ['retirement','Retirement','Here’s to the next chapter','Sunset','fff0de 654129 c56a37 ffd2a4'],
  ['quince','Quinceañera & sweet sixteen','A milestone celebration','Orchid','fdf1ff 67245e b35793 f4d6f5'],
  ['social','Party & social','Let’s get together','Citrus','fffada 36451e a07115 fce39a'],
  ['general','Other celebrations','You’re invited','Jade','edf8f3 1d4943 478779 cceae1']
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

// Light paper, dark ink, foil, tint. Reverse designs use their own dark paper.
const layouts = [
  ['arch','Arch'],['bloom','Garden','faf7ed 294431 65834e dce6c8'],
  ['deco','Black Tie','211f26 fff0d1 e4bd79 4b4142'],['modern','Modern'],
  ['ribbon','Silk Ribbon','fff4f1 601936 a34261 f3c8d3'],['wave','Poolside','e0f7f4 0d4351 208082 8edfd8'],
  ['press','Letterpress','fff9eb 36251e 984420 f4dcc6'],['stars','Stardust','172448 fff6e1 eec983 36456c'],
  ['post','Air Mail','fffaf3 163d5f bc5143 d8e6f2'],['line','Fine Line'],
  ['tile','Porcelain','f3f7ff 193d7a 345ca0 c9ddfa'],['fete','Confetti','fff4d7 602440 d23e51 ffc476']
];
const catalog = new Map();
for (const [category,label,heading,tone,colors] of collections) {
  layouts.forEach(([layout,style,palette],variant)=>{
    const [paper,ink,accent,detail] = (palette || colors).split(' ').map(v=>'#'+v);
    const id = category+'-'+layout;
    const name = palette ? style : tone+' '+style;
    catalog.set(id, Object.freeze({id,name,category,label,heading,variant,layout,paper,ink,accent,detail}));
  });
}
export function getTemplate(id) { return catalog.get(id) || null; }
export function templatesFor(category) {
  return layouts.map(([layout])=>getTemplate(category+'-'+layout)).filter(Boolean);
}
