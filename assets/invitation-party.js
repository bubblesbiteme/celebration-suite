// Party stationery. The 600 × 760 drawings use only local shapes and colors.
// The names, wording and art are fixed. Event details are overlaid by the renderer.
const N='none', W='#fff', K='#1e1a32', Y='#ffcc36', O='#ff7338', R='#f84267',
  P='#ff9fc0', G='#50b587', B='#3585ec', M='#57e1da', V='#8851da', C='#fff2d8';
const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const palette=(colors,i)=>colors[i%colors.length];
const shape=(tag,attr,f,s=N,w=2)=>`<${tag} ${attr} fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
const path=(d,f,s,w)=>shape('path',`d="${d}"`,f,s,w);
const line=(d,s=K,w=3)=>path(d,N,s,w);
const dot=(x,y,r,f,s,w)=>shape('circle',`cx="${x}" cy="${y}" r="${r}"`,f,s,w);
const oval=(x,y,rx,ry,f,s,w)=>shape('ellipse',`cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"`,f,s,w);
const box=(x,y,a,b,f,r=0,s,w)=>shape('rect',`x="${x}" y="${y}" width="${a}" height="${b}" rx="${r}"`,f,s,w);
const at=(x,y,art,z=1,a=0)=>`<g transform="translate(${x} ${y}) rotate(${a}) scale(${z})">${art}</g>`;
const flip=art=>`<g transform="translate(600) scale(-1 1)">${art}</g>`;
const pair=art=>art+'<g transform="scale(-1 1)">'+art+'</g>';
const both=art=>art+flip(art);
const ends=art=>art+at(600,760,art,1,180);
const trim=(color,w=4,d=18,r=0)=>box(d,d,600-2*d,760-2*d,N,r,color,w);
const sun=(x,y,r,f,n=14)=>at(x,y,many(n,i=>at(0,0,path('M-9-27L0-50 9-27Z',f),1,i*360/n))+dot(0,0,30,f),r/50);
const glint=(x,y,r,f=Y)=>at(x,y,path('M0-30Q3-2 24 0Q2 2 0 30Q-2 2-24 0Q-3-2 0-30',f),r/30);
const star=(x,y,r,f=Y,a=0)=>at(x,y,path('M0-47L14-15 46-13 21 10 30 43 0 25-30 43-21 10-46-13-14-15Z',f),r/47,a);
const smile=(y,c=K)=>dot(-13,y,3,c)+dot(13,y,3,c)+line(`M-7 ${y+4}q7 10 14 0`,c,2.5);
const flower=(x,y,r,f,c=Y,n=8)=>at(x,y,many(n,i=>at(0,0,oval(0,-25,12,23,f),1,i*360/n))+dot(0,0,14,c),r/48);
const heart=(x,y,r,f,a=0)=>at(x,y,path('M0 34C-73-9-18-49 0-19C18-49 73-9 0 34Z',f),r/35,a);
const leaf=(f=G)=>path('M0 0Q-39-32 0-72Q39-32 0 0',f)+line('M0 0V-51',W,1.6);
const fern=(x,y,z,a,f)=>at(x,y,line('M0 0V-126',f)+pair(many(4,i=>at(0,-i*28,leaf(f),.87-i*.075,49)))+at(0,-96,leaf(f),.79),z,a);
const flowers=(colors)=>many(9,i=>flower(i*75,43*Math.sin(i*2)+25,36+i%3*14,palette(colors,i),palette(colors,i+1),5+i%3));
const cloud=(x,y,z,f=W)=>at(x,y,path('M-50 20a20 20 0 1 1 3-40a27 27 0 0 1 51-7a24 24 0 0 1 41 10a19 19 0 1 1 5 37Z',f),z);
const rainbow=(x,y,r,colors)=>at(x,y,many(colors.length,i=>{
  const a=96-i*12;
  return line(`M-${a} 0a${a} ${a} 0 0 1 ${2*a} 0`,colors[i],11);
}),r/100);
const confetti=(colors,n=27,h=134)=>many(n,i=>{
  const f=palette(colors,i),x=(i*173+33)%600,y=(i*37+10)%h;
  return i%3===0?dot(x,y,3+i%8,f):at(x,y,box(-5,-10,10,20,f,2),.65+i%5/7,i*31);
});
const waves=(colors,start=627)=>many(colors.length,i=>at(0,start+i*36,
  path(`M0 0${('q50-42 100 0t100 0').repeat(3)}V250H0Z`,colors[i])));
const pennants=(colors,y=0)=>at(0,y,line('M0 0Q300 113 600 0',K)+many(10,i=>{
  const t=(i+.5)/10;
  return at(600*t,226*t*(1-t),path('M-29-2H29L0 58Z',palette(colors,i)),1,22-44*t);
}));
const balloons=(x,y,colors,z=1)=>at(x,y,colors.map((f,i)=>{
  const dx=72*(i-(colors.length-1)/2),dy=Math.abs(dx)*.52;
  return line(`M${dx} ${dy}Q${dx} 102 0 146`,K,1.5)+at(dx,dy,oval(0,0,46,55,f)+path('M-7 62L0 49 7 62Z',f)+line('M-30-12q1-18 19-25',W,5),1,dx*.24);
}).join(''),z);
const cake=(x,y,z,icing,tier)=>at(x,y,oval(0,59,106,11,tier)+box(-78,-15,156,72,tier,8)+box(-78,16,156,12,icing)
  +many(5,i=>at(i*28-56,-15,box(-4,-36,8,36,B)+path('M0-39Q-13-47 0-62Q13-47 0-39',Y)))
  +path('M-78-15H78V2q-13 26-26 0t-26 0t-26 0t-26 0t-26 0t-26 0Z',icing),z);
const citrus=(x,y,r,f,z=W)=>at(x,y,dot(0,0,50,z,f,6)+many(8,i=>at(0,0,path('M0-4L-14-39Q0-44 14-39Z',f),1,i*45)),r/50);
const disco=(x,y,r,colors)=>at(x,y,line('M0-180V-65',colors[0])+dot(0,0,64,colors[0])+many(10,j=>{
 const n=[4,6,8,10,10,10,10,8,6,4][j];
 return many(n,i=>box(i*12-6*n+1,j*12-59,10,10,palette(colors,i*13+j*7+i*j),1));
})+glint(-30,-22,26,W)+glint(39,28,21,W),r/64);
const drink=(x,y,z,a,f)=>at(x,y,line('M0-3V61M-27 62H27',K,4)+path('M-60-48H60L0 9Z',W,K,4)+path('M-41-36H41L0 3Z',f)
 +line('M4-12L50-75',K)+dot(31,-51,12,R),z,a);
const notes=(x,y,z,f,a)=>at(x,y,path('M-34 19V-38L35-53V2H27V-32L-26-20V19Z',f)
 +oval(-39,20,14,10,f)+oval(22,4,14,10,f),z,a);
const stripes=(colors,n=12,h=64)=>many(n,i=>box(i*600/n,0,600/n+.4,h,palette(colors,i)));
const checked=(a,b,h=30,n=2)=>many(n,j=>many(Math.ceil(600/h),i=>box(i*h,j*h,h+.3,h+.3,(i+j)%2?a:b)));
const record=(x,y,r,f)=>at(x,y,dot(0,0,84,K)+[51,61,71].map(a=>dot(0,0,a,N,'#53526a')).join('')+dot(0,0,29,f)+dot(0,0,7,W),r/84);
const fun=[R,Y,M,V,O], candy=[P,Y,'#bda7fe','#8ae6c7'];
const lights=(colors,y)=>at(0,y,line('M0 0Q300 155 600 0',K)+many(15,i=>{
 const t=(i+.5)/15;
 return at(t*600,310*t*(1-t),box(-5,-2,10,15,K)+oval(0,22,10,14,palette(colors,i)));
}));
const birthday=[
 ['Disco Fever','Birthday dance party','271345 fff6f6 ff82cf 8c56d3','canopy','deco',
  disco(300,105,91,['#7433c4',P,M,W,'#cb84ff','#ff5fa4'])+both(glint(111,78,38,P)+glint(166,158,21,W)+glint(58,242,23,M))
  +at(0,637,many(5,j=>many(12,i=>box(i*50,j*29,47,26,palette([P,'#9254dc',M,'#ff58a2'],i*3+j*j+i*j)))) )],
 ['Lemon Spritz','A birthday aperitivo','fff5ce 184538 c3541b ffdc68','left','italic',
  ends(fern(0,152,1.45,35,'#478559')+citrus(58,25,84,Y)+citrus(185,31,56,O))+drink(482,70,.85,12,O)+drink(115,687,.85,-12,Y)],
 ['Make a Wish','Blow out the candles','fce1ec 66153b cd2751 86dece','footer','playful',
  pennants(fun)+ends(confetti(fun,19,97))+cake(300,645,1.4,W,R)+both(glint(85,581,32,V)+glint(137,657,25,O))],
 ['Midnight Vinyl','Birthday listening party','ff653b 28122b 452044 ffcc44','poster','bold',
  ends(record(76,22,123,Y)+record(506,31,105,M)+notes(292,69,.88,K,-19))+trim(K,5)],
 ['Pool Club','Birthday splash','c4f9fa 073a64 ee4273 35caca','footer','bold',
  waves(['#62d4e5','#009fd8','#007baf'],592)+sun(102,34,116,Y)+cloud(467,61,.95)
  +at(371,629,dot(0,0,66,N,W,37)+many(4,i=>at(0,0,line('M-24-61Q0-70 24-61',R,37),1,90*i)),1,-26)],
 ['Fiesta de Cumpleaños','¡Feliz cumpleaños!','fff0be 642134 c93841 1baca1','canopy','bold',
  pennants(fun)+at(0,94,pennants([...fun].reverse()))+ends(both(flower(26,15,75,R,Y,10)))+at(0,692,flowers([V,O,Y,G,R]))],
 ['Vegas Royale','Birthday night out','133b37 fff1cf ecbd68 be2135','medallion','deco',
  trim('#d6b26e',4,26,32)+ends(many(3,i=>at(235+65*i,73+Math.abs(i-1)*13,
   box(-36,-53,72,106,W,7,K)+[heart(0,0,20,R),path('M0-26L20 0 0 26-20 0Z',R),star(0,0,21,K)][i],1,20*(i-1))))
   +both(many(7,i=>dot(26,180+i*66,7,Y)))],
 ['Flower Power','Another trip around the sun','ffd8ac 672341 d85147 eec353','center','playful',
  ends(flowers([O,'#ffb43e',R,P,'#c43355'])+flower(40,241,42,Y,O,6)+flower(568,197,49,'#ec5465',Y,6))],
 ['Race Day','Birthday grand prix','fffdf7 151825 b6281f e0e2e3','ticket','bold',
  ends(checked(K,W)+at(0,65,stripes([R,R,Y,K,W],5,24)))+both(box(24,125,6,510,K))],
 ['Afterglow','A birthday at sunset','ffe9d8 6e2337 c34444 f7a980','footer','italic',
  ends(many(6,i=>glint(i*94+72,i%2?73:41,i%2?13:26,'#d97557')))+dot(300,655,112,'#ff834a')+waves(['#ed5c57','#bd395d','#79347b'],650)],
 ['Neon Arcade','Level up your birthday','1e1140 fff5ff 76f4df e144cc','arch','mono',
  trim(M,5,21,26)+trim('#ff4eca',3,36,18)+ends(many(7,i=>at(83+i*72,94,
    path('M0 18l-21-21v-14h14v7H7v-7H21v14Z',i%2?M:P))))],
 ['Sky High','Birthday wishes','e9f8fe 1c3961 2968a4 f37668','right','serif',
  balloons(93,7,fun.slice(0,3),.94)+cloud(437,27,1.66)+cloud(536,108,.7)+balloons(497,659,[R,Y,P],.84)
    +cloud(81,728,1.96)+cloud(244,679,.82)]
];

const bear=(x,y,z,f='#b77851')=>at(x,y,pair(dot(37,-32,21,f)+dot(37,-32,12,C))
 +oval(0,0,49,44,f)+oval(0,16,26,21,C)+dot(-20,-6,4,K)+dot(20,-6,4,K)+oval(0,8,9,6,K)
 +line('M0 13v9q-7 7-12-1M0 22q7 7 12-1',K,2),z);
const castle=(x,y,z,a,b)=>at(x,y,box(-112,-15,224,87,a)+box(-45,-75,90,118,b)+pair(box(63,-41,50,113,b)
 +path('M51-40L88-109 125-40Z',a)+box(82,-25,12,26,W,6))+path('M-59-75L0-161 59-75Z',a)
 +path('M-24 72V22a24 24 0 0 1 48 0V72',W)+dot(0,-37,12,W),z);
const fish=(x,y,z,f,a)=>at(x,y,path('M-30 0L-54-22V22Z',f)+oval(0,0,36,23,f)+dot(18,-5,4,K)
 +path('M0 0Q-27-23-19 6Q-14 16 0 0',W),z,a);
const kids=[
 ['Blast Off','Countdown to a birthday','151341 f4fbff c4b3ff 79ebf5','footer','bold',
  dot(121,35,81,O)+at(121,35,oval(0,0,140,15,N,Y,12),1,-21)+both(many(8,i=>star(18+i%3*19,70+i*83,7+(i*7)%11,W,i*21)))
  +at(330,647,path('M-20 30L-43 53Q-58-4-20-13M20 30L43 53Q58-4 20-13',R)
  +path('M-20 30Q-39-34 0-89Q39-34 20 30Z',W)+dot(0,-19,16,B,M,5)+path('M-17 35L0 89 17 35',Y),1.26,46)+cloud(55,751,1.9)],
 ['Dino Dig','A roaring birthday','e3f6cc 163e2b 3d854b febb48','footer','playful',
  both(fern(0,0,1.13,127,'#41844a')+fern(-24,21,1.3,174,G))+sun(342,40,65,Y)
  +waves(['#a6ce86','#427f51'],719)+at(285,666,
    many(6,i=>at(-81+26*i,-48+Math.abs(i-3)*6,path('M-14 0L0-27 15 2Z',O)))
    +path('M-67-22L-156-39Q-111 28-69 22M40 12Q90 15 79-100Q122-94 109-37Q114 33 41 35',G)
    +oval(0,0,86,49,G)+pair(box(28,14,30,63,G,13))+oval(111,-96,46,29,G)+dot(116,-107,5,K)
    +line('M130-90q10 10 24-3',K)+dot(2,-12,14,Y)+dot(-23,8,8,Y))],
 ['Safari Scouts','Into the wild','ffefb8 422d19 b75924 47885d','canopy','playful',
  ends(both(fern(-10,0,1.4,111,G)+fern(-18,0,1.18,157,'#317955')))
  +sun(300,107,107,O,18)+bear(300,107,1.41,'#f5b338')+both(flower(191,728,45,O,W,5))],
 ['Enchanted Kingdom','A royal birthday','ffe5fb 5f276e bc4280 ffbe55','footer','italic',
  pennants([P,'#efafed',Y])+castle(300,696,1.05,'#aa59c7','#f784aa')+both(many(6,i=>glint(40+i%2*25,100+i*114,18,Y)))],
 ['Work Zone','Let’s build a party','ffda55 211e21 b53a00 fba338','poster','bold',
  ends(many(15,i=>at(i*48-53,0,path('M0 0H25L65 48H40Z',K))))
  +at(286,669,path('M-114-47H36L15 7H-90Z',O,K,6)+path('M35-52H77L109-13V18H35Z',Y,K,6)+box(49,-41,25,28,K)+box(-103,6,213,15,K)+pair(dot(66,29,26,K)+dot(66,29,10,W)))],
 ['Under the Sea','Dive into the fun','d6fcfc 124366 0c7691 ff825b','center','playful',
  at(600,760,waves([M,'#31c0d5','#159dbf'],661),1,180)+waves(['#76d8cc','#34b9c9','#0d87ac'],674)
  +fish(350,100,1.12,O,5)+fish(188,661,1.52,R,-15)+fish(422,687,1.15,Y,-6)
  +both(many(8,i=>dot(24+i%3*16,i*67+141,4+i%4*3,N,'#41b8cc',2)))],
 ['Big Top','Step right up','fff7df 133961 d12c36 fbbb55','canopy','deco',
  stripes([R,C],10,80)+many(10,i=>dot(i*60+30,80,30,i%2?C:R))+star(300,154,46,Y)
   +at(0,730,checked(R,C,30,1))+ends(many(7,i=>star(34,149+i*77,13,B)))],
 ['Game On','Birthday all-stars','1b6f48 ffffff ffd758 99cf72','ticket','bold',
  trim(W,4,23)+ends(box(165,-10,270,78,N,0,W,4))+both(many(11,i=>box(20,124+i*52,37,4,W)))
  +dot(300,684,69,O,K,5)+line('M232 684H368M300 615V753M252 635Q315 684 252 733M348 635Q285 684 348 733',K,5)],
 ['Unicorn Skies','A magical birthday','f0e6ff 592366 9c3aac ff87b3','canopy','playful',
  rainbow(299,192,172,candy)+cloud(134,182,1.19)+cloud(458,182,1.19)
  +both(glint(46,331,32,Y)+glint(57,511,21,V)+cloud(79,752,1.7)+star(196,671,41,P,-9))
  +at(300,712,path('M-110 39Q-96-82 0-53Q96-82 110 39Z',W)+path('M-25-45L0-101 25-45Z',Y)
    +pair(path('M45-51L80-90 87-23Z',W)+line('M24 0q18 21 36 0',K,5))+flower(0,-53,25,P))],
 ['Pixel Quest','Birthday adventure','181920 d6ff48 7fdbff e254eb','split','mono',
  many(10,i=>at(18,i*78,box(0,0,70,70,N,0,palette(fun,i),8)+box(17,18,30,30,palette(fun,i))))
  +at(357,677,box(-112,-54,224,108,M,38)+box(-88,-9,58,18,K)+box(-68,-29,18,58,K)+dot(52,8,13,R)+dot(78,-14,13,V))
  +many(6,i=>star(150+i*81,61,25,Y))],
 ['Little Artist','Paint the town','fff9ef 33204b a6418f 63b5ea','left','bold',
  ends(many(4,i=>at(70+145*i,3,path(`M-70 0H70V35Q47 16 35 71T-9 58Q-23 13-70 44Z`,palette(fun,i)),1.05)))
  +both(many(6,i=>dot(22+i%2*26,177+i*87,6+i%4*5,palette(fun,i))))],
 ['Birthday Express','All aboard','d3f0ff 193b61 c93225 ffca42','footer','serif',
  cloud(104,66,1.25)+cloud(359,40,.7)+sun(540,20,72,Y)+box(0,706,600,12,K)
  +many(3,i=>at(106+195*i,647,box(-85,-33,162,68,palette([Y,B,R],i),7)
   +pair(dot(50,36,23,K)+dot(50,36,10,W))+(i<2?box(-85,-37,162,8,K):box(-86,-87,80,63,R)+box(-76,-76,54,39,W)+box(33,-63,27,41,K))))]
];
const nursery=['#c9785f','#edab72','#ffd58e','#8ba186'];
const moon=(x,y,z,f)=>at(x,y,path('M20-66A68 68 0 1 0 63 40A70 70 0 0 1 20-66',f)+star(27,-17,22,f),z,-16);
const stroller=(x,y,z,f,t)=>at(x,y,line('M-62 8L-88-18H-110',K,6)+path('M-75 0A75 65 0 0 0 75 0',f)+path('M7-8V-74Q72-73 75-8Z',t)
  +pair(dot(43,64,18,K)+dot(43,64,9,W)),z);
const bee=(x,y,z,a)=>at(x,y,oval(-12,-18,12,19,W,K)+oval(7,-18,15,16,W,K)+oval(0,0,34,20,Y,K)
  +line('M-16-16Q-23 0-16 16M0-19Q-8 0 0 19',K,9)+dot(21,-4,3,K),z,a);
const bow=(x,y,z,f)=>at(x,y,pair(path('M0 0Q10 54 68 40L54 26L84 14Q35 34 0 0',f)+path('M0 0Q78-75 64-11Q65 18 0 0',f)
 +line('M0-2Q30-23 53-18',W,1.6))+dot(0,-2,11,f,W),z);
const baby=[
 ['Honey Bear','We can bearly wait','fdf0df 543018 a46537 eab987','canopy','serif',
  bear(300,117,1.89)+bee(127,92,.84,-21)+bee(477,161,.77,12)+at(0,727,flowers([Y,C,'#db894a']))],
 ['Little Sprout','A little sprout is growing','f6f9e8 324933 517951 c8d9af','left','italic',
  ends(fern(10,216,1.15,4,'#72885b')+fern(60,0,1.11,105,G))+at(147,700,leaf('#559469')+at(0,0,leaf('#78ad77'),.8,54)+path('M-38 0H38L30 58H-30Z','#db9877'))],
 ['Lullaby','Over the moon','28365d fff7df ffe09e a8b9de','crest','italic',
  moon(302,82,.94,'#fddb8a')+ends(both(many(4,i=>line(`M${34+i*54} 0v${27+i%3*27}`,C,1)+star(34+i*54,27+i%3*27,12,C))))
  +cloud(300,750,2)],
 ['Earth Rainbow','A little ray of sunshine','fff7ed 573b2e b76850 e1b090','canopy','serif',
  rainbow(300,204,193,nursery)+ends(both(many(4,i=>dot(27,i*87+74,9,palette(nursery,i)))))+at(600,760,rainbow(300,0,126,nursery),1,180)],
 ['Sunday Stroll','Baby shower','fcf6eb 254777 416db3 b5d1ea','medallion','italic',
  trim('#699ace',2,24,45)+ends(stripes(['#bfdbfb',W],30,37))+stroller(300,94,.66,'#5684ca','#97bbea')+bow(300,677,1.05,B)],
 ['Sweet as Can Bee','A little honey is on the way','fff7d7 553913 bf7935 ffdf57','right','playful',
  ends(many(4,i=>at(39+69*i,32+i%2*60,path('M-34-19L0-39 34-19V19L0 39-34 19Z',i%2?Y:'#f5bd43')))+bee(455,75,1.27,-24))],
 ['Cloud Nine','Floating on cloud nine','dfedfc 314965 769eb2 ffffff','footer','serif',
  both(cloud(82,42,1.69)+cloud(244,24,1.1))+balloons(302,577,[P,Y,'#94b8e7'],.91)+many(5,i=>cloud(i*151,716-i%2*42,1.7))],
 ['Soft Bows','A baby shower','fff1f2 6f2e47 c05479 f8c1d7','arch','italic',
  trim('#d78599',3,37,83)+bow(300,93,1.42,'#ce6985')+both(many(5,i=>heart(37,182+100*i,12,'#d78599')))+at(0,760,flowers([P,W,'#e495af']))],
 ['Tiny Sailor','Ahoy, little one','f8ffff 173754 de5641 82d9eb','footer','bold',
  pennants(['#1e5582',R,M])+at(300,662,path('M-119-8H119L68 50H-61Z',B)+path('M-9-18H-94L-9-128Z',R)+path('M4-18V-89L84-18Z',M))+waves([M,B],695)],
 ['Wildflower Meadow','Baby in bloom','ffedd1 4f3e2a ae5336 edae80','footer','italic',
  ends(both(fern(0,0,.82,121,'#698351')))+many(15,i=>line(`M${i*43} 760v-${59+i%4*38}`,G,4)+flower(i*43,701-i%4*38,31,palette([W,O,Y,P],i),Y,5))],
 ['Storybook Bunny','Some bunny is on the way','fceee4 60402c c28061 edcbbb','canopy','serif',
  at(300,147,pair(oval(33,-66,22,70,W)+oval(33,-66,12,52,P))+oval(0,0,72,60,W)+smile(7)+heart(0,6,6,R))
  +both(fern(10,754,.87,37,'#8f986d')+flower(169,705,41,W,O))],
 ['Tiny Toes','A baby sprinkle','f1fcf2 215349 2a7d6a a9d8c8','ticket','modern',
  ends(confetti(candy,35,97))+at(300,89,pair(oval(27,11,15,30,G)+many(5,i=>dot(12+i*8,-26+2*i,6-i*.64,G))))]
];

const blue='#74baf7', coral='#f784aa', duo=[coral,blue];
const question=(x,y,f,z=1)=>at(x,y,line('M-29-21C-29-66 40-61 29-21Q25-10 4 2V21',f,16)+dot(4,42,10,f),z);
const fireworks=(x,y,r,a,b)=>at(x,y,many(16,i=>at(0,0,line('M0-14V-46',i%2?a:b,3)+dot(0,-60-i%2*12,3,i%2?a:b),1,i*22.5)),r/68);
const parcel=(x,y,z,a,b)=>at(x,y,box(-61,-28,122,78,a)+box(-67,-36,134,18,b)+box(-10,-24,20,74,b)
 +at(0,-37,pair(path('M0 0Q58-55 51-16Q45 0 0 0Z',b))),z);
const envelope=(x,y,z,a,b)=>at(x,y,box(-74,-40,148,80,a,7)+path('M-74-40L0 14 74-40Z',b)+heart(0,9,15,W),z,-8);
const reveal=[
 ['The Big Pop','Pop in for the reveal','fff6f5 5f3651 c45376 68b4e8','canopy','bold',
  balloons(300,35,[blue,coral,K,blue,coral],1.03)+question(300,36,W,.58)+ends(confetti(duo,28,83))+both(glint(50,234,21,R))],
 ['Written in the Stars','A little star is on the way','1f2544 fff4da e9cdae 9ab0db','medallion','serif',
  ends(many(6,i=>star(47+101*i,32+i%2*43,10+i%3*6,palette([P,blue,C],i),21*i)))+moon(299,93,.86,C)+question(299,669,C,.84)+trim(C,1.7,20)],
 ['Team Pink or Blue','Pick your team','fcfdf6 1d345a c43671 64bcf3','ticket','bold',
  ends(stripes(duo,2,105)+both(many(5,i=>star(i*48+54,53,14,W))))+both(many(10,i=>box(18,146+i*51,41,5,K)))],
 ['What Will Baby Bee?','Join us for the buzz','fff8cf 3f321a 9f642c eac03e','footer','playful',
  lights([Y,O,W],-7)+bee(297,609,2,-16)+flower(89,725,82,W,Y)+flower(487,735,93,W,Y)+glint(422,570,31,O)+glint(134,605,27,Y)],
 ['Paint Splash','A colorful surprise','fff9f0 52265a b5377d 6295ea','left','modern',
  ends(many(2,i=>at(i*479+51,10,many(11,j=>at(0,0,oval(0,64,12,63,duo[i])+dot(0,140,3+j%4,duo[i]),.55+.09*(j%5),j*33))+dot(0,0,68,duo[i]))))
  +question(290,89,K,.91)],
 ['Sealed with Love','A secret to share','f5dfee 582343 b1507f e7abba','crest','italic',
  envelope(300,91,1.17,W,'#e5aac9')+both(many(9,i=>heart(30+(i%2)*22,60+i*79,9+i%4*2,i%2?W:coral,-23)))+bow(300,689,1.3,'#be6389')],
 ['Bow or Bow Tie','The big reveal','e5f4ff 3a3656 b33f6e e993bf','arch','serif',
  trim(blue,3,21,105)+trim(P,3,32,99)+bow(300,89,1.35,coral)
   +at(300,670,pair(path('M0 0L73-43Q87 0 73 43Z',B)+line('M14 0L58-9',M))+box(-14,-20,28,40,K,5))],
 ['Little Firecracker','A sparkling surprise','30194a fff6e8 ffb1da 69e2f1','poster','deco',
  ends(fireworks(98,43,85,P,Y)+fireworks(330,69,58,Y,W)+fireworks(509,40,91,blue,M))+both(many(6,i=>glint(42,i*75+182,12,i%2?P:M)))],
 ['Secret Inside','Unwrap the surprise','fbecd5 774321 b96735 d8bc8d','footer','serif',
  at(0,-12,pennants(nursery))+many(3,i=>parcel(128+i*171,686-i%2*37,1+i%2*.39,nursery[i],W))+glint(320,547,17,O)],
 ['Cotton Candy Clouds','On cloud nine','f3edff 493070 834fc3 e3acfc','canopy','playful',
  many(5,i=>cloud(i*152,27+i%2*54,1.73,i%2?P:blue))+question(300,150,V,.89)+many(5,i=>cloud(i*147,736-i%2*45,1.7,i%2?blue:P))],
 ['Two Little Paws','A sweet surprise','e4f2e5 245649 459573 e8c98e','center','italic',
  bear(224,83,1.05)+bear(376,83,1.05,'#d9986a')+heart(300,55,29,R)+both(fern(4,757,1.32,54,'#418968')+fern(56,763,.96,76,G))+question(300,677,'#448663',.93)],
 ['Roll the Film','The grand premiere','ffdbbc 522331 ad274c ec9e66','split','mono',
  box(0,0,125,760,K)+many(10,i=>box(8,78*i+6,9,29,W)+box(107,78*i+6,9,29,W)+box(25,78*i+6,74,65,duo[i%2],6)+question(62,78*i+37,W,.4))
  +ends(star(346,69,33,R)+star(425,69,18,O)+star(267,69,18,O))]
];

const pine=(x,y,z,f)=>at(x,y,box(-7,-17,14,44,'#773f34')+path('M0-108L-38-49H-24L-53-9H-36L-61 16H61L36-9H53L24-49H38Z',f)
 +star(0,-102,13,Y),z);
const snow=(x,y,z,f)=>at(x,y,many(6,i=>at(0,0,line('M0 0V-46M-12-38L0-24 12-38',f,4),1,i*60)),z);
const bauble=(x,y,z,f)=>line(`M${x} 0V${y}`,K,2)+at(x,y,box(-10,-53,20,18,Y)+dot(0,0,40,f)+line('M-38-8L-22 6-7-8 8 6 23-8 39 6',W,5)+glint(-14,-22,8,W),z);
const candle=(x,y,z,f)=>at(x,y,box(-12,-55,24,64,f,4)+path('M0-61Q-22-79 0-100Q22-79 0-61',Y),z);
const pumpkin=(x,y,z,f)=>at(x,y,line('M-1-28Q-4-62 10-59','#3e552f',11)+oval(0,0,65,43,f)+oval(0,0,35,45,N,'#cd531b',4),z);
const holiday=[
 ['Fir & Cranberry','Season’s greetings','103f34 fff2db ddb878 af3644','footer','serif',
  lights([Y,R,W],-20)+many(7,i=>pine(i*96,725,.71+i%3*.39,i%2?'#4ba177':'#29775a'))+waves([W],742)+both(many(6,i=>glint(35,168+i*75,15,C)))],
 ['Ice Palace','A winter gathering','e3f6ff 174469 337ba5 92cfed','center','italic',
  ends(many(6,i=>snow(26+107*i,41+i%2*19,.55+i%3*.52,i%2?W:'#83c4dd'))+snow(18,206,.93,W))+trim(W,5,24)],
 ['Haunted House','A haunting invitation','2b1648 fff1cc ffaa3c be75de','footer','deco',
  dot(449,29,110,'#ffaf4d')+many(4,i=>at(77+i*142,53+i%2*36,path('M0 0Q-24-34-55-13Q-33-8-36 9Q-15 4 0 23Q13 4 36 9Q33-8 55-13Q24-34 0 0',K),.73+i%2*.28,13-i*6))
  +castle(291,703,.95,K,'#56327c')+both(pumpkin(87,719,1.28,O))],
 ['Harvest Supper','Gather in gratitude','ffefcf 662d17 9e421c dca545','center','serif',
  both(fern(17,3,1,145,'#ba582c')+fern(37,-21,1.26,108,'#db9438'))+many(5,i=>pumpkin(58+i*118,718+i%2*13,1+i%2*.32,palette([O,'#f5bf4e','#9a9936'],i)))],
 ['Midnight Countdown','Ring in the new year','181820 fff3cb e7bc55 b4965e','canopy','deco',
  dot(300,55,157,N,'#eebf67',4)+many(60,i=>at(300,55,box(-2,-148,4,i%5?9:22,Y),1,i*6))+line('M220 4L300 55V-12',C,6)
   +fireworks(155,716,86,Y,W)+fireworks(448,732,104,C,Y)],
 ['Festival of Lights','Happy Hanukkah','e7ebff 163573 2455bf d4b673','footer','serif',
  both(many(3,i=>at(90+i*88,64,path('M0-30L26 15H-26ZM0 30L26-15H-26Z',N,B,3))))
  +many(9,i=>candle(124+44*i,i===4?632:665,.85,'#2f59bd'))+line('M112 672H488M300 671V737M243 737H357','#cfa043',10)],
 ['Candy Cane Lane','A holiday treat','fff7e8 872343 c52545 1f8a66','ticket','playful',
  ends(many(13,i=>at(51*i-32,0,path('M0 0H24L-18 65H-42Z',R)))+bow(300,95,1.15,'#1f8560'))+trim('#228858',3,20,21)],
 ['Ribbon & Pine','You’re on the nice list','fff4ec 5b1a26 bc173e e8bd98','canopy','italic',
  many(7,i=>bauble(43+i*85,54+(i*23)%103,.71+i%3*.24,palette([R,'#057662','#d9ae63'],i)))
  +at(600,760,both(fern(0,0,1.25,112,'#246448')),1,180)+bow(300,703,1.21,R)],
 ['Valentine Social','With love','fedde0 91133b d2274d ffacbd','poster','bold',
  ends(many(7,i=>heart(43+86*i,54+i%2*37,26+i%2*13,i%2?W:R,i%2?17:-17)))+both(many(10,i=>dot(30,163+i*49,7,R)))],
 ['Festival of Color','Celebrate the season','4d1558 fff5c9 fbc54a e7773d','arch','italic',
  ends(many(10,i=>flower(34+60*i,52-i%2*42,37+i%2*19,i%2?R:O,Y,13))
  +at(300,118,path('M-41-8H41Q0 46-41-8Z',O)+path('M0-14Q-23-34 0-64Q23-34 0-14',Y)))],
 ['Stars & Stripes','Let freedom ring','fff7ea 11385c b92437 a2c2ea','left','bold',
  box(0,0,600,109,'#163f76')+many(9,i=>star(36+66*i,54,24,W))+many(3,i=>box(0,634+52*i,600,25,'#c93342'))],
 ['Spring Fête','Welcome spring','f5edfc 513060 8c59a2 ec9ab5','footer','playful',
  at(0,33,flowers(candy))+many(6,i=>at(45+i*102,674+11*(i%2),oval(0,0,42,63,palette(candy,i))+line('M-41-5L-22 9 0-6 22 9 41-5',W,7),1,i%2?13:-10))
  +waves(['#85c87b'],734)]
];

const hills=(cols,y=600)=>many(cols.length,i=>at(0,y+i*42,path('M-80 111Q74-61 216 46T605 25V296H-80Z',cols[i])));
const peaks=(x,y,z,f)=>at(x,y,path('M-175 60L0-139 175 60Z',f)+path('M-60-71L0-139 60-71 23-82 9-59-26-85Z',W),z);
const clock=(x,y,z,f)=>at(x,y,dot(0,0,61,W,f,5)+many(12,i=>at(0,0,box(-2,-55,4,8,f),1,i*30))+line('M-31-21L0 0V-40',f,5),z);
const plane=(x,y,z,f,a)=>at(x,y,path('M0-82C13-82 10-51 11-24L72 12V30L9 15 6 51 30 72V82L0 74-30 82V72L-6 51-9 15-72 30V12L-11-24Q-15-82 0-82',f),z,a);
const books=(colors)=>many(14,i=>at(43*i,0,box(0,0,41,76+i*17%65,palette(colors,i),3)+box(3,56+i*17%65,35,4,Y)));
const palm=(x,y,z,a)=>at(x,y,path('M-18 0Q-23-106 8-170Q3-97 8 0Z','#76492d')
 +at(6,-162,many(7,i=>at(0,0,path('M0 0Q42-69 116 9L76-3 74-10 61-6 45-11Z',i%2?'#176966':'#2b9078'),1,i*37-42))),z,a);
const retireGold='#dfb564';
const retirement=[
 ['Out of Office','The next adventure begins','dcecff 154261 136db4 e7aa62','canopy','mono',
  cloud(59,51,1.72)+cloud(452,93,1.61)+plane(256,97,1.14,B,54)+many(12,i=>dot(22+i*15,215-i*6,3,B))+at(600,760,cloud(60,0,2.2)+cloud(365,18,1.9),1,180)],
 ['The Open Road','Here’s to new horizons','fff1d3 642f26 b64626 e79941','footer','bold',
  sun(300,12,136,O)+both(cloud(47,63,1.02))+peaks(80,688,.91,'#b86337')+peaks(434,694,1.1,'#ce8041')
  +hills(['#7d8044','#3e5c43'],675)+path('M209 760L301 664 399 760','#635950')+line('M300 707V729M300 738V760',W,6)],
 ['Golden Years','With our deepest appreciation','171b23 fff5dd ddbf85 665132','diamond','deco',
  trim(retireGold,2,20)+trim(retireGold,2,32)+ends(both(line('M15 113L113 15M15 151L151 15',retireGold,4))
  +many(5,i=>glint(204+48*i,89,40-Math.abs(i-2)*11,retireGold)))],
 ['Fairway Days','Teeing up retirement','eaf7de 1a4c34 328058 eac655','footer','serif',
  cloud(446,66,1.21)+sun(91,21,72,Y)+hills(['#80c460','#57ad6a','#357c44'],611)+line('M335 687V546',K,5)
  +path('M337 546L449 577 337 607Z',R)+oval(335,688,29,7,K)+dot(197,683,17,W)],
 ['Off the Clock','It’s time to celebrate','f5ecdc 33334a 98643b e6be89','crest','serif',
  trim('#916538',2,24,62)+clock(301,85,1.02,'#775031')+at(300,683,glint(0,0,39,'#916538')+pair(line('M37 0H198','#916538')))],
 ['Island Time','Retirement in paradise','ffe8de 673633 a73e29 ff9f48','footer','italic',
  both(fern(0,0,1.23,118,'#0c7567'))+dot(308,663,125,'#ff8841')+waves(['#37b6b8','#158b93'],660)
  +both(palm(16,762,1,-21))],
 ['A Vintage Year','A toast to retirement','f7ecdf 592036 8d3557 b5965b','center','italic',
  ends(fern(3,4,1.19,99,'#818858')+many(10,i=>dot(108+(i%3)*26-(Math.floor(i/3)*21),71+Math.floor(i/3)*19,13,i%2?'#742942':'#9b405b'))
  +drink(414,78,.81,21,'#8b2444'))],
 ['Final Chapter','A new chapter awaits','efe5c9 473125 8a4325 c8ad72','medallion','serif',
  ends(books(['#785037','#294e40','#943f2d','#26364d','#b38347']))+both(box(41,154,2,442,'#996332'))],
 ['Open Waters','Smooth sailing ahead','152d43 fffdf0 98d2e7 f5a865','footer','modern',
  both(many(4,i=>glint(39+i*57,23+i%2*37,12,C)))+moon(288,62,.84,C)+path('M172 669H431L382 727H215ZM190 650L301 547V650ZM317 650V554L409 650Z',W)
  +waves(['#4698b1','#2b6987'],685)],
 ['Trailhead','Happy trails','d9eeec 203e36 386a5c 799488','footer','bold',
  cloud(83,28,1.94)+cloud(409,42,1.34)+peaks(164,693,1,'#84ab99')+peaks(417,692,1.08,'#497768')
   +many(10,i=>pine(i*65,747,.5+i%3*.26,i%2?'#22534b':'#2f685b'))],
 ['Standing Ovation','Honoring a remarkable career','511934 ffded8 f9af53 a34054','canopy','deco',
  both(path('M0 0H317Q149 169 54 129Q71 296 0 502Z','#9d273d')+line('M46 101Q164 155 312 0',Y,5))
  +star(300,124,66,Y)+at(0,647,lights([Y,W],0))],
 ['Farewell Luau','A retirement celebration','fff9d1 1c544e 137165 d46925','right','playful',
  ends(fern(0,122,1.43,55,'#199679')+flower(99,56,92,O,Y,5)+flower(232,15,54,R,W,5)+citrus(536,67,44,Y))]
];

const vinyl=(f)=>many(7,i=>record(30+94*i,16+21*(i%2),65,palette(f,i)));
const pizza=(x,y,z,a)=>at(x,y,path('M-63-39Q0-59 63-39L0 86Z',Y)+line('M-65-40Q0-61 65-40','#d67c27',17)
 +dot(-25,-17,14,R)+dot(24,-4,14,R)+dot(-4,23,13,R),z,a);
const mug=(x,y,z,a,b)=>at(x,y,oval(43,-4,28,26,N,a,9)+box(-44,-38,91,74,a,21)+oval(0,-33,43,10,b)
 +line('M-21-53q14-9 2-22M0-53q15-8 1-28M22-53q14-9 2-22',a,4),z);
const social=[
 ['Cocktail Hour','Let’s raise a glass','fedcc9 581926 b72940 f9975b','center','italic',
  drink(229,84,.84,19,R)+drink(365,84,.84,-19,O)+ends(both(citrus(16,7,82,O)+citrus(49,99,41,Y)))
   +many(7,i=>glint(114+62*i,692,13+(i%2)*14,O))],
 ['Slice Night','You’re invited for pizza','fff3ce 7b1d18 ce382e d1df90','poster','bold',
  ends(checked('#db4031',C,22,2)+pizza(294,72,.82,-15))+both(box(23,69,5,617,'#ca302c'))],
 ['Sunday Pour','Brunch with friends','fff0db 553624 a0522c f7b746','left','serif',
  ends(stripes(['#facd8c',C],15,24)+mug(122,99,.97,'#a05835','#573024')+citrus(462,49,72,O)+citrus(530,87,43,Y))],
 ['Vinyl Lounge','Music after dark','20192f fff2e5 f79e72 cf629c','arch','deco',
  ends(vinyl([P,M,Y])+notes(306,126,.55,Y,-7))+both(many(5,i=>glint(32,203+i*93,12,P)))],
 ['Cinema Club','Movie night','fff6d9 212039 bc2b35 e8c35b','ticket','mono',
  ends(box(0,0,600,95,K)+many(12,i=>box(8+i*50,8,35,14,C)+box(8+i*50,74,35,14,C))+many(6,i=>star(54+i*99,49,17,Y)))
   +both(dot(0,380,37,'#ce372a'))],
 ['Garden Table','Meet us in the garden','e8efda 304829 5b7e3a d59874','right','italic',
  ends(fern(11,138,1.22,42,'#618946')+at(168,49,flowers([W,Y,'#f8ac8c']),.62)+flower(56,84,51,W,Y,6))],
 ['Backyard BBQ','A backyard cookout','fff8eb 542c21 bb402b f3c42e','footer','bold',
  lights([R,Y,G],0)+at(300,628,line('M-56 99L25 30M56 99L-25 30',K,9)+path('M-95 0A95 70 0 0 0 95 0',R)
   +line('M-105 0H105',K,10)+many(3,i=>at(-43+44*i,-13,path('M0 0Q-32-41 0-63Q-4-44 14-40T0 0',O))))+at(0,734,checked(R,C,26,1))],
 ['Game Night','Roll the dice','094b43 fff5cc fbc852 db542d','center','playful',
  ends(many(4,i=>at(80+146*i,75,box(-42,-42,84,84,W,11)+dot(-21,-21,8,K)+dot(21,21,8,K)
   +(i%2?dot(0,0,8,K):dot(-21,21,8,K)+dot(21,-21,8,K)),1,i*23-39)))],
 ['The Reading Room','Join our book club','fee9cf 54263b 9a4054 cb946b','split','serif',
  at(0,600,books(['#ae4b5d','#ce9358','#722335','#183c4b']),1,-90)+box(0,600,127,160,'#722335')
  +mug(434,703,1,'#a44d49','#633222')+line('M168 109H552','#ad6656',3)],
 ['Rooftop Sunset','An evening together','35255c ffeace ffac52 ff7290','footer','modern',
  lights([Y,P,C],-17)+dot(318,650,113,'#f56670')+many(13,i=>at(i*47,737-(i*43%142),
    box(0,0,49,201,'#19162e')+many(6,j=>box(9+15*(j%2),12+17*Math.floor(j/2),8,10,Y))))],
 ['Neon Karaoke','Take the mic','230b4a fffaff 9df6dc fc61a0','poster','bold',
  trim('#fc61a0',7,24,24)+ends(notes(127,95,.87,M,-11)+notes(484,92,.68,Y,21)
   +at(301,81,path('M-19-4H19L10 62H-10Z',M)+dot(0,-25,37,P)+line('M-31-25H31',K,5),1,35))],
 ['Picnic in the Park','See you outdoors','f1f8ce 21412d 3c7040 efb54a','canopy','playful',
  checked(G,W,24,2)+sun(302,113,87,Y)+at(305,108,smile(0))+cloud(117,115,.97)+cloud(502,67,1)
  +at(0,693,flowers([W,Y,R]))+at(0,718,checked(G,W,24,2))]
];
const general=[
 ['Paper Lanterns','Please join us','172e44 fff2da fbc571 d96541','canopy','serif',
  many(7,i=>at(43+i*85,53+(i*37)%95,line('M0 0V-165',C)+oval(0,0,35,47,palette([Y,O,R],i))+box(-12,-49,24,7,K)
   +line('M-34 0H34M-31 16H31M-31-16H31',C,2)))+many(10,i=>glint(39+59*i,660+i%2*46,12,C))],
 ['Wild Fern','An invitation','e7f6ee 264f41 407b56 84c8a1','split','italic',
  many(5,i=>fern(14,154+i*148,1,34,i%2?G:'#387761'))+line('M166 20V740','#70956f',2)+flower(509,76,34,W,Y,5)],
 ['Abstract Studio','You’re invited','ffe6cb 1d2444 b9503c 5360b8','left','modern',
  ends(dot(41,21,119,'#ed643b')+box(180,0,178,75,'#354db1')+at(502,-3,rainbow(0,0,89,[K,V,R,Y]),1,180))],
 ['Just Because','Let’s get together','fecbd9 6e174b b72d4c ff855a','center','playful',
  ends(many(5,i=>heart(60+i*120,65,48,palette([R,O,W,V,Y],i),24-i*13)))+trim(W,3,23,52)],
 ['Ribbon Cutting','Celebrate with us','fff4ec 5a161f c53641 f3bc66','crest','deco',
  ends(box(0,68,600,26,'#ac2534')+bow(300,81,1.43,R))+trim('#b68036',2,28,20)],
 ['Color Parade','Be our guest','ffefc4 313657 3c5ea7 e7b14d','poster','bold',
  ends(stripes(fun,20,70)+many(20,i=>dot(15+i*30,69,15,palette(fun,i))))+both(many(11,i=>dot(39,120+52*i,9,palette(fun,i))))],
 ['Copper Canyon','Gather with us','f7e6cc 632f25 ac4c2f cb7b59','footer','serif',
  many(6,i=>glint(73+i*93,82-i%2*37,14,'#924433'))+dot(393,633,99,'#ef9e4e')+hills(['#db774c','#b94f39','#713938'],596)],
 ['North Star','A special gathering','173441 fef9d8 d8b463 8bc6cf','diamond','serif',
  trim('#dbb979',2,38)+ends(at(300,84,many(8,i=>at(0,0,path('M0-66L11 0H-11Z',i%2?Y:C),1,i*45)))
   +both(line('M73 84H214','#dbb979',2)))],
 ['Postage Paid','An invitation for you','fffbee 263d66 ba4549 4788c3','ticket','mono',
  ends(many(18,i=>at(i*36,0,path('M0 0H18L0 25H-18Z',i%2?R:B)))+envelope(303,88,.96,B,blue))],
 ['At the Seashore','We’d love to see you','e5f8ff 114860 307492 7cd0d4','right','italic',
  both(cloud(112,27,1.22))+line('M203 112Q222 92 244 112Q264 92 284 112M306 56Q325 36 347 56Q367 36 387 56',K)
  +waves(['#9ee3db','#6ac8cc','#4096aa','#1f6f97'],644)],
 ['Marigold','An occasion to remember','fff9e7 7c4216 b46a0f f2cc59','arch','italic',
  trim('#c98d42',3,31,114)+ends(both(flower(79,82,61,Y,O,15)+flower(186,52,41,O,Y,13)+flower(36,163,31,O,Y,12)))],
 ['Silver Screen','Save the date','ededec 26242b 525164 c6c5ce','medallion','modern',
  ends(many(5,i=>box(i*28,17+i*15,600-56*i,1+i,K))+both(dot(28,121,10,K)))+both(line('M28 152V610',K,2))]
];
export const party={birthday,kids,baby,reveal,holiday,retirement,social,general};
