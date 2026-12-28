// Original stationery artwork in a 600 × 760 frame. The copy stays live in HTML.
// Order within each collection is persisted by the invitation catalog.
const paper='~p', ink='~i', foil='~a', wash='~d';
function card(name,heading,palette,composition,font,art) {
  const tokens = palette.split(' ');
  const colors = {'~p':tokens[0],'~i':tokens[1],'~a':tokens[2],'~d':tokens[3]};
  return [name,heading,palette,composition,font,
    '<g stroke-linejoin="round" stroke-linecap="round">'+art.replace(/~[piad]/g,k=>'#'+colors[k])+'</g>'];
}
const series=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const group=(transform,art,opacity=1)=>`<g transform="${transform}" opacity="${opacity}">${art}</g>`;
const at=(x,y,art,s=1,r=0,opacity=1)=>group(`translate(${x} ${y}) rotate(${r}) scale(${s})`,art,opacity);
const mirror=art=>art+group('translate(600 0) scale(-1 1)',art);
const flip=art=>group('translate(600 760) rotate(180)',art);
const both=art=>art+flip(art);
const corners=art=>both(mirror(art));
const line=(d,stroke=foil,w=2,fill='none')=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const fill=(d,c=foil)=>line(d,'none',0,c);
const oval=(x,y,rx,ry,c=foil,stroke='none',w=2)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}" stroke="${stroke}" stroke-width="${w}"/>`;
const dot=(x,y,r,c=foil,stroke='none',w=2)=>oval(x,y,r,r,c,stroke,w);
const rect=(x,y,w,h,c=foil,r=0,stroke='none',sw=2)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${stroke}" stroke-width="${sw}"/>`;
const frame=(m=22,c=foil,w=2,r=0)=>rect(m,m,600-m*2,760-m*2,'none',r,c,w);
const star=(x,y,r,c=foil)=>at(x,y,fill('M0 -15 Q1 -1 11 0 Q1 1 0 15 Q-1 1 -11 0 Q-1 -1 0 -15',c),r/15);
const sparkles=(n,width,height,c=foil)=>series(n,i=>star(13+(i*83)%width,11+(i*i*23+17*i)%height,3+i%8,c));
const rays=(n,r,R,c=foil,w=2)=>series(n,i=>at(0,0,line(`M0 -${r}V-${i%2?R:Math.round((r+R)/2)}`,c,w),1,i*360/n));
const bow=(c=foil)=>line('M0 0Q-83 -71 -97 -30C-117 19 -53 18 0 0Q83 -71 97 -30C117 19 53 18 0 0M0 0Q-58 -19 -99 -20M0 0Q56 -19 99 -20',c,3)
  +fill('M-6 0C-16 31 -56 20 -76 62L-60 56L-49 65C-43 33 -4 34 3 0M6 0C17 31 54 26 76 62L60 56L49 65C43 33 4 34 -3 0',c)
  +rect(-10,-10,20,20,c,6);
const heart=(x,y,s=1,c=foil)=>at(x,y,fill('M0 22C-49 -9 -16 -34 0 -13C16 -34 49 -9 0 22',c),s);
const gem=(c=foil,b=wash)=>line('M-45 -10L-28 -30H28L45 -10L0 35ZM-45 -10H45M0 35L-20 -10L0 -30L20 -10Z M-20 -10L-28 -30M20 -10L28 -30',c,2.5,b);
const laurel=(c=foil)=>line('M0 0Q-78 -35 -59 -107',c,2)+series(6,i=>at(-i*(20-i*1.6),-i*(8+i*1.75),fill('M0 0Q-8 -15 -35 -13Q-22 0 0 0Q3 -15 -9 -34Q-15 -12 0 0',c),.95-i*.06,12*i));
const wreath=(x,y,s,c=foil)=>at(x,y,laurel(c)+group('scale(-1 1)',laurel(c)),s);
const twig=(c=ink)=>line('M0 0Q8 -69 64 -150',c,1.6)
 +series(5,i=>at(i*(4+i*1.6),-12-i*27,fill('M0 0Q-24 -10 -20 -43Q1 -23 0 0Q13 -27 45 -22Q25 -1 0 0',c),1.15-i*.1,i*6));
const rose=(c=wash,outline=foil)=>line('M-40 -11C-40 -35 -21 -32 -12 -39C9 -54 20 -33 35 -28C50 -24 47 -4 46 7C47 32 29 37 17 39C0 58 -12 40 -23 42C-39 39 -56 15 -40 -11Z',outline,1.7,c)
 +line('M-40 -11C-17 -44 24 -30 33 11C42 1 34 -27 6 -34M-38 26Q-18 7 11 28Q20 37 29 35M-38 18Q-44 -17 -6 -26M-16 19Q-34 1 -16 -17Q12 -31 21 -6Q29 10 3 23M-4 20Q21 13 10 -10Q3 -20 -11 -14Q-24 -2 -12 10Q7 20 9 2Q4 -10 -7 -5Q-13 2 -4 5',outline,1.9);
const blossom=(c=wash,b=foil,n=7)=>series(n,i=>at(0,0,line('M0 0C-40 -38 -15 -64 0 -50C15 -64 40 -38 0 0Z',b,1.6,c),1,i*360/n))+dot(0,0,11,b);
const bouquet=(a=wash,b=paper,leaves=ink,edge=foil)=>
   at(0,0,twig(leaves),1.16,81)+at(0,0,twig(leaves),1,-7)
  +at(13,-3,twig(edge),.88,33)+at(54,25,twig(leaves),.64,84)
  +at(10,-68,rose(b,edge),.84,20)+at(73,-13,blossom(b,edge),.76,-12)
  +at(109,36,rose(a,edge),.62,56)+at(5,-3,rose(a,edge),1.12,-13);
const swag=(a=wash,b=foil)=>mirror(at(10,6,bouquet(a,paper,b,ink),1.15,23));
const shell=(c=foil)=>series(13,i=>at(0,0,line('M0 0 Q-14 -65 -6 -77 Q0 -85 6 -77 Q14 -65 0 0',c,1.6),1,i*13-78));
const band=(c=foil)=>both(rect(0,0,600,25,c)+rect(0,31,600,3,c));
const seal=(art,c=foil,b=paper)=>dot(0,0,57,b,c,3)+dot(0,0,50,'none',c,1)+art;
const rings=dot(-17,0,27,'none',foil,5)+dot(17,0,27,'none',foil,5)+star(38,-28,11);
const tide=(y,c=wash,d=foil)=>fill(`M0 ${y}q151 -68 302 0t298 0V760H0Z`,c)
  +series(5,i=>line(`M0 ${y+i*20+9}q154 -70 300 0t300 0`,d,2));
const skyline=(c=wash)=>series(16,i=>{
  const h=36+(i*i*17+28*i)%142;
  return rect(i*38,760-h,39,h,c)+rect(i*38+6,751-h,26,12,c)+
    series(Math.floor(h/19),j=>line(`M${i*38+8} ${751-j*19}h4m7 0h4`,paper,4));
});
const pearl=(x,y,r)=>dot(x,y,r,paper,foil,1.2)+dot(x-r*.28,y-r*.28,r*.35,'#ffffff');
const drape=(x,y,w,h,c=foil)=>line(`M${x} ${y}q${w/2} ${2*h} ${w} 0`,c,1.6)+series(15,i=>pearl(x+w*i/14,y+h*i*(14-i)/49,4+i%2));
const arch=(m,c=foil,w=2)=>line(`M${m} ${760-m}V300A${300-m} ${300-m} 0 0 1 ${600-m} 300V${760-m}Z`,c,w);
const sparkleBand=(c=foil)=>both(sparkles(44,576,104,c));
const burst=(x,y,s=1,c=foil)=>at(x,y,rays(28,10,65,c,3)+star(0,0,17,c),s);
const ribbon=(x,y,c=foil)=>at(x,y,fill('M-42 8H42V108L0 82L-42 108Z',c)+line('M-34 11V95L0 73L34 95V11',paper,2));

export const formal = {
  wedding: [
    card('Maison de Soie','Together with their families','fff9ee 37261f b88b4f e8cbb7','crest','italic',
      frame(21,foil,1)+frame(29)+corners(line('M29 87A58 58 0 0 0 87 29M20 127A104 104 0 0 0 124 20',foil,1.2))
      +at(300,86,seal(at(0,0,rings,.83)))+at(300,682,shell(),.62)+line('M159 684H441',foil,1)),
    card('Florentine Rose','The wedding of','fff6ed 4c2329 9d6857 ecc9bd','center','serif',
      frame(42,foil,1.5)+both(at(35,53,bouquet(wash,'#fff9f3','#536b4f',foil),.88,11))
      +both(at(557,45,twig('#8e956d'),.78,115))),
    card('The Savoy','Request the pleasure of your company','131e2e fff0d5 dfb96e 7e633c','diamond','deco',
      frame(15)+frame(25,foil,1)+corners(line('M18 188L188 18M18 154L154 18M18 126L126 18M52 227V52H229',foil,2))
      +both(at(300,75,rays(40,35,66)+gem(foil,paper),1,-1))),
    card('Cypress Villa','A celebration of marriage','f8f4e7 243b30 9a8246 acb598','footer','serif',
      frame(19,foil,1)+at(300,74,rings,.8)+fill('M0 635Q175 572 382 651T600 612V760H0Z',wash)
      +series(8,i=>at(i<4?33+i*44:434+(i-4)*44,712,fill('M-2 0V-15Q-32 -29 0 -159Q32 -29 2 -15V0Z',ink),.67+i%4*.09))
      +line('M195 712V612H405V712ZM225 612V578L300 543L375 578V612M222 581H378M189 620H411',ink,2,paper)
      +series(5,i=>line(`M${215+i*37} 709v-46a11 11 0 0 1 22 0v46Z`,ink,2,wash))+line('M0 713H600M0 726H600',ink,2)),
    card('The Cathedral','On our wedding day','fcfbf9 28353c 9e834f e5dfcf','arch','serif',
      arch(16)+arch(25,foil,1)+arch(36,foil,1)+at(300,101,shell(),.77)+at(300,676,bow(),.56)
      +mirror(at(40,714,twig('#77897d'),.86,-25))),
    card('Champagne Tower','A toast to the newlyweds','251516 ffe5c4 f1bd82 885b4d','canopy','italic',
      sparkleBand()+series(3,j=>series(j+1,i=>at(300+(i-j/2)*81,33+j*62,
        line('M-40 0Q-34 22 0 22T40 0ZM0 22V60M-22 60H22',foil,2)+fill('M-31 6H31Q0 32 -31 6',wash))))
      +frame(12,foil,1)),
    card('Provence Lace','The marriage of','edeeff 312e52 766891 d4cdec','medallion','italic',
      corners(series(10,i=>at(i*31,26,blossom(paper,foil),.36))+series(10,i=>at(26,i*39,blossom(paper,foil),.36)))
      +at(300,100,blossom(wash,foil,10),.86)+at(300,656,rose(wash,foil),.71)),
    card('Sea Glass Vows','Join us as we exchange vows','effafb 193b48 8f7744 a3ccca','footer','serif',
      tide(616)+tide(678,ink,foil)+at(300,658,shell(),1.25)+mirror(line('M65 75Q80 65 103 88Q119 61 141 63',ink,2)+star(157,52,10))),
    card('Black Satin','You are cordially invited','fffcf6 171717 9c7b46 e6d4b9','left','deco',
      rect(0,0,600,32,ink)+rect(547,0,53,760,ink)+rect(529,0,6,760,foil)+rect(65,659,510,4,ink)
      +at(479,63,bow(ink),1.15,-18)+at(470,660,seal(rings,foil,ink),.8)),
    card('Olive Grove','For the wedding of','f3f3e7 2b3c21 ab8852 98a37b','split','italic',
      rect(0,0,123,760,ink)+rect(131,0,3,760,foil)+series(6,i=>at(47,112+i*133,twig(wash),.9,i%2?-32:0))
      +series(5,i=>at(81,132+i*127,rose(paper,foil),.64))
      +line('M190 94H539M190 669H539',foil,1.2)),
    card('Starlit Ballroom','A wedding under the stars','132637 f3edda c6b07d 415065','canopy','serif',
      mirror(drape(-110,-10,399,98)+drape(-11,0,303,136))+line('M300 0V135',foil,2)+at(300,154,gem(foil,paper),.95)
      +both(sparkles(19,560,79))+at(300,680,rays(40,15,61)+star(0,0,18))),
    card('Velvet & Wax','The honor of your presence is requested','590e21 fef4df e6c078 8c3447','center','serif',
      both(fill('M0 0H600L300 108Z',wash)+line('M0 9L300 117L600 9',foil,2))
      +frame(28,foil,1.5)+at(300,107,seal(at(0,0,rose(paper,foil),.85),foil,ink),.78)+at(300,672,rings,.78))
  ],
  engagement: [
    card('The Yes Ring','We said yes','fff4e4 522718 b57639 edc381','canopy','italic',
      mirror(line('M0 95H210M0 102H196'))+dot(300,125,62,'none',foil,8)+at(300,54,gem(),1.35)+star(395,66,21)+star(175,108,10)+frame(16)),
    card('Heartbeats','Let’s celebrate our engagement','fbd8dc 82182c bd213a ffedf2','poster','bold',
      both(series(7,i=>heart(44+i*85,64,i%2?1.6:.95,i%2?foil:ink)))),
    card('Champagne Pop','Cheers to forever','173632 fff9d9 f4c46f 5a8877','left','modern',
      series(32,i=>dot(550+(i*31)%78-37,(i*79)%770,3+i%13,'none',foil))+burst(94,89,.8)+fill('M0 650L396 760H0Z',wash)),
    card('Moonstruck','It’s official','251841 f7ecfd d3abfc 8a78b9','center','serif',
      arch(29,wash,4)+sparkleBand()+dot(300,86,53,ink)+dot(322,70,48,paper)+star(324,90,22)+at(300,678,rings)),
    card('Pink Envelope','A little love note','fff1f0 641c3f c94b61 f3acbc','right','italic',
      rect(20,0,9,760,foil)+rect(37,0,3,760,foil)+at(441,93,rect(-78,-47,156,94,wash,3,foil)+line('M-78 -47L0 10L78 -47M-78 47L-19 -7M78 47L19 -7')+heart(0,5,.85),1,-10)+heart(97,684,1.4)),
    card('Emerald Cut','Our engagement party','074334 e1f7da 88d0ad 196456','diamond','deco',
      corners(fill('M0 0H170L0 169Z',wash)+line('M0 150L150 0M0 180L180 0',foil,3))+both(at(300,82,gem(),1.6))),
    card('Lovers’ Lane','A new chapter begins','fff2d3 632612 c45f30 f6bc65','footer','serif',
      dot(301,676,107,wash)+fill('M0 560Q170 584 309 695Q485 590 600 584V760H0Z',foil)+fill('M0 735Q235 632 600 680V760H0Z',ink)+heart(300,70,1.2)),
    card('Something Blue','An engagement soirée','f0f5ff 1a3560 527ebf b4cef1','crest','italic',
      frame(23,foil,3,62)+wreath(300,150,1)+at(300,87,gem(),.9)+at(300,679,bow())),
    card('Tied Together','We’re tying the knot','ece5d6 312818 766035 baa980','split','serif',
      line('M70 0V760M82 0V760',foil,6)+at(77,363,bow(ink),.75,90)+line('M180 612H535',foil,2)),
    card('Sweethearts','The future newlyweds','fdc7cb 541836 bf1249 ffe5e5','medallion','playful',
      corners(heart(34,43,1.74,foil)+heart(100,61,.7,ink)+heart(53,108,.62,ink))+heart(300,79,2.8,wash)+heart(300,79,1.95)),
    card('City Lights','A toast to our engagement','182130 fbe5cd fdd687 47556c','footer','modern',
      skyline()+line('M319 596V551',foil,3)+star(319,551,13)+sparkles(43,568,120)),
    card('Wildflower Promise','The engagement of','f3efe2 2d4829 7c8e52 f3bc80','arch','italic',
      arch(18,ink,2)+both(series(5,i=>at(160+i*70,79+23*Math.sin(i*2),blossom(i%2?paper:wash,foil,5),.63))))
  ],
  bridal: [
    card('Bows & Blush','A shower for the bride','ffeaef 801543 af3254 ef89ac','canopy','italic',
      line('M0 78H600M0 91H600',foil,5)+at(300,84,bow(),2)+mirror(at(92,691,bow(),.73))),
    card('Garden Tea','Tea with the bride-to-be','fff8e8 253c3e 367773 e5bb8b','canopy','serif',
      line('M231 78H368Q358 147 300 147T231 78M361 88Q421 71 387 113L348 121M195 152Q300 183 405 152Z',foil,4,wash)+at(299,113,rose(paper,foil),.46)+corners(at(42,55,twig(),.95,95))),
    card('Amalfi Lemons','She found her main squeeze','fffde3 16456a 276887 f9cb21','center','playful',
      band(foil)+corners(at(56,63,twig('#517634'),.84,95)+at(62,70,oval(0,0,44,29,wash,ink,1.3)+line('M-32 0Q-28 -17 -9 -20',paper,4),1,36))),
    card('Pearls Before Vows','Join us for a bridal shower','fdf5ef 5e3d43 b18c66 e3c0b6','crest','serif',
      both(mirror(drape(-149,0,440,109)+drape(-100,0,328,137)))+at(300,86,rose(),1)),
    card('The Veil','Here comes the bride','e7ebf8 29314e 8394c0 fdfcf9','split','italic',
      fill('M66 92Q-29 367 4 755Q87 687 163 743L66 92Z',wash)+line('M66 92Q93 452 75 690M66 92Q0 582 37 741',foil,1.2)+at(68,94,blossom(wash,foil),1.1)+frame(12,foil,1)),
    card('Petal Bar','In bloom for the bride','fbefe0 54232e c74b5f fac853','footer','bold',
      series(8,i=>at(33+i*76,606+i%3*39,line('M0 0V188',ink,4)+blossom(i%2?foil:wash,ink,6),.88))+at(473,69,blossom(wash,ink,5),.72)),
    card('Mimosa Morning','Brunch for the bride-to-be','fff0d3 873213 dc672d f7b949','right','modern',
      both(at(48,28,dot(0,0,99,wash,foil,6)+rays(10,0,95,paper,5),1.2))+dot(34,187,19,foil)+dot(58,229,11,foil)),
    card('Peony Pavilion','A bridal celebration','671536 fde7de fab0ad bb515e','arch','italic',
      arch(19,foil,2)+arch(29,foil,1)+mirror(at(40,722,bouquet(wash,paper,foil,foil),.74,4))+at(300,88,bow(),.76)),
    card('Blue Willow','A shower in her honor','f7faf6 143d69 416894 c8dced','center','serif',
      frame(12,ink,3)+frame(34,foil,1)+both(series(6,i=>at(27+i*98,26,twig(foil),.55,78)))+both(at(300,104,blossom(wash,ink,8),.75))),
    card('Vichy Picnic','The bridal party picnic','fff9f3 601c25 c2605e edccc9','ticket','playful',
      both(series(15,i=>rect(40*i,0,20,115,wash))+group('translate(0 0)',series(3,i=>rect(0,i*40,600,20,foil)),.46))+frame(14,ink,2,10)),
    card('Sage Bouquet','Shower her with love','f6f4eb 294634 879668 cfdaaa','left','serif',
      both(at(539,38,bouquet(paper,wash,ink,foil),.68,117))+rect(62,139,99,4,foil)),
    card('Ballet Slipper','Before the big day','f8d6e0 66153d a43666 fdeadf','medallion','italic',
      corners(line('M18 300Q23 43 180 33M0 166L131 0',foil,2))+both(at(300,75,bow(),1.03,6))+frame(24,foil,2,115))
  ],
  gala: [
    card('Venetian Masque','An evening of enchantment','20122c fff2ce dfb45e 702c59','canopy','deco',
      mirror(at(300,93,line('M0 -11Q-57 -67 -146 -66Q-126 41 -56 55Q-10 54 0 83',foil,3,wash)+line('M-21 10Q-58 -27 -105 -6Q-62 35 -21 10Z',foil,4,paper)+at(-112,-36,twig(foil),.68,-92)))+at(300,92,gem(foil,paper),.57)+sparkles(18,566,51)+frame(14)),
    card('The Deco Society','An invitation to the gala','151718 f1d598 bf934e 63512e','diamond','deco',
      corners(at(0,0,rays(96,0,166),1))+both(at(300,130,shell(),1.42))+frame(35,foil,4)+frame(46,foil,1)),
    card('Ruby Curtain','One unforgettable evening','380710 fff5e5 f7b977 8b142c','center','serif',
      mirror(fill('M0 0H300Q69 46 40 340Q92 487 60 760H0Z',wash)+line('M167 0Q34 91 41 337Q22 582 46 760M0 322L65 353',foil,4))+at(300,102,gem(),1.1)),
    card('Legacy Ball','A celebration of generosity','f6eee1 43321e a7843c dfcaa1','crest','serif',
      wreath(300,154,1.05)+at(300,87,star(0,0,41))+frame(14,foil,6)+frame(30,ink,1)+both(line('M69 93H181M419 93H531',foil,1))),
    card('Under the Spotlight','An evening in the spotlight','192535 ffffff c7eafb 3c5576','poster','bold',
      both(fill('M0 0H359L0 198Z',wash)+line('M0 177L359 0M0 189L382 0')+burst(480,71,.93))),
    card('Diamond Jubilee','A dazzling evening awaits','17394b f4f8f9 c8dded 5585a2','medallion','deco',
      corners(at(42,46,gem(),.72,45)+at(116,44,gem(),.45)+at(42,129,gem(),.43,90))+at(300,81,gem(),1.75)+frame(15,foil,1)+sparkles(24,574,106)),
    card('The Giving Tree','Growing a better future','f7f5e9 233e2c 9b7537 759565','footer','serif',
      series(9,i=>at(8+i*73,734,twig(i%2?wash:ink),.58+.16*(i%4),-22))+line('M0 735H600',foil,5)+at(300,72,heart(0,0,1.6))),
    card('Metropolitan Night','An evening in the city','12112a f8e6fd f57ea7 7d5c92','footer','modern',
      skyline()+burst(169,87,.99)+burst(381,61,1.18,ink)+burst(474,101,.58)+line('M0 746H600',foil,4)),
    card('Emerald Benefactors','Your presence makes a difference','022f2e f3ecc7 e6c276 155557','split','serif',
      rect(0,0,130,760,wash)+series(7,i=>at(66,79+i*112,shell(),.83))+rect(138,0,3,760)+line('M181 109H539M181 648H539')),
    card('Constellation Benefit','An evening for our cause','252351 dedfff c8a7ee 827ece','right','modern',
      line('M67 751L19 488L58 327L17 130L141 42L213 134L397 52L515 86',wash)+[ [67,751],[19,488],[58,327],[17,130],[141,42],[213,134],[397,52],[515,86] ].map(([x,y])=>star(x,y,18)).join('')+sparkles(38,572,123,ink)),
    card('Black Tie Affair','The pleasure of your company','faf7f1 171511 b79758 e4ddd1','canopy','serif',
      fill('M0 0H199L300 110L401 0H600V46L418 44L300 176L185 45H0Z',ink)+at(300,113,fill('M0 -14L-75 -44V44L0 15L75 44V-44Z',ink)+rect(-18,-19,36,38,foil,6))+frame(18)),
    card('Benefactor Garden','A gala in full bloom','201c31 fbe7cd dbac80 944e6e','arch','italic',
      arch(25,foil,3)+swag(wash,'#788d7b')+mirror(at(36,704,bouquet(),.69,-2))+at(300,678,rose(),.94))
  ],
  anniversary: [
    card('Golden Years','A celebration of lasting love','faf1d9 43300c b99339 e6cb79','canopy','serif',
      both(line('M0 34H600M0 40H600',foil,2))+at(300,122,rays(48,58,105)+rings,1)),
    card('Still in Bloom','Our love keeps growing','fff0ed 511835 a35368 ef9c9d','footer','italic',
      series(6,i=>at(44+i*103,699-i%2*51,rose(i%2?wash:paper,foil),1.47,i*38))+mirror(at(59,37,twig('#727955'),.9,84))),
    card('Silver Keepsake','Celebrating our anniversary','ededf4 242b42 717888 bbc2d1','medallion','deco',
      frame(33,foil,1,105)+frame(46,foil,3,92)+both(at(300,82,seal(heart(0,0,1.48),ink,wash),.91))),
    card('Love Letters','Our story continues','fff4e1 532721 863739 dca895','left','italic',
      both(series(12,i=>line(`M${i*53} 0l-21 22`,i%2?ink:foil,14)))+at(489,88,seal(heart(0,0,1.42,ink),foil,wash),.87,-11)+line('M66 640H395M66 651H278',foil,2)),
    card('Vow Renewal','As we renew our vows','264436 fff8db c09d53 c6d0a1','crest','serif',
      both(at(300,89,rings)+wreath(300,141,.88,wash))+frame(23,foil,1)),
    card('Sunset for Two','Another trip around the sun','ffe9d6 6b2520 c63f32 f9ac5e','footer','modern',
      dot(300,661,113,wash)+tide(653,foil,paper)+tide(717,ink,wash)+mirror(line('M192 74q27 -8 44 12q12 -25 40 -24',ink,3))),
    card('Champagne Bubbles','Cheers to the years','27211f f8ead3 d6a46c 81604b','right','deco',
      series(28,i=>dot((i*43)%59+4,(i*53)%779,9+i%14,i%3?wash:'none',foil))+both(series(16,i=>dot(121+(i*109)%447,16+(i*39)%100,3+i%7,i%2?foil:wash)))),
    card('Two Hearts','Side by side','ffeef4 941b32 c52945 f79eb1','poster','bold',
      at(238,81,heart(0,0,3.3,wash),1,-15)+at(350,81,heart(0,0,3),1,12)+both(rect(0,0,600,14,ink))+series(9,i=>heart(44+i*64,681,1.11,i%2?ink:foil))),
    card('Always Olive','Celebrating a life together','f9f6ed 3c4718 929453 e0d4b6','arch','serif',
      arch(23)+mirror(at(225,107,twig(),1,-104))+mirror(at(245,668,twig(),.99,-139))+heart(300,94,.87,ink)),
    card('Pearl Strand','A timeless love','ffeada 5b2723 b78873 f3c7b6','split','italic',
      rect(0,0,131,760,wash)+series(22,i=>pearl(59+Math.sin(i*.48)*28,i*36,16))+at(119,210,bow(ink),.5,-42)),
    card('Date Night','A toast to us','2d1021 fdebe3 ed9473 b1375f','ticket','modern',
      both(rect(0,0,600,108,wash)+line('M0 121H600',foil,3)+series(13,i=>dot(13+i*48,0,11,paper))+heart(300,58,1.5,ink))),
    card('Eternal Flame','The love that lights our way','161832 fbf0da f9d693 d46f54','center','italic',
      sparkleBand()+both(at(300,80,fill('M0 -68Q-7 -26 -32 -7Q-66 50 0 60Q59 38 32 -11Z',wash)+fill('M0 -12Q-44 44 0 60Q38 39 0 -12'))))
  ],
  quince: [
    card('Belle of the Ball','Her moment to shine','fce5f0 611640 b77932 f4b3dc','canopy','italic',
      at(300,113,line('M-90 48L-119 -56L-55 -2L-48 -62L0 -19L48 -62L55 -2L119 -56L90 48ZM-89 33H89',foil,5,wash)+at(0,11,gem(foil,paper),.47))+sparkleBand()+frame(14)),
    card('Butterfly Garden','Watch her spread her wings','eee4ff 4c135d 8653a8 d7a5e9','center','italic',
      corners(series(3,i=>at(48+i*48,122-i*50,line('M0 0Q-68 -78 -29 -9Q-58 45 0 1Q58 45 29 -9Q68 -78 0 0ZM-6 -19L0 -9L6 -19',foil,2,wash),i===1?1.4:.72,i*29-22)))),
    card('Starlight Waltz','A night to remember','17153a ffe7ec efb1dc a570cb','medallion','serif',
      sparkleBand()+series(8,i=>at(46+i*73,0,line(`M0 0V${58+i*11}`,foil,1.6)+star(0,58+i*11,22,i%2?foil:ink)))+frame(15,wash)),
    card('Enchanted Palace','Her fairy tale begins','ebf4ff 313367 7176b5 c1bdea','footer','serif',
      series(5,i=>at(62+i*119,760,rect(-45,-107,90,110,wash,1,foil)+fill('M-57 -107L0 -190L57 -107Z')+line('M0 -190V-218L33 -207L0 -197',ink,2,ink)+rect(-13,-85,26,45,paper,13,foil),i===2?1.01:i%2?.67:.83))+sparkles(25,576,104)),
    card('Roses in Red','An evening in her honor','710a18 fff5e6 f3c578 b61937','arch','deco',
      arch(24)+both(at(54,47,bouquet(wash,paper,foil,foil),.94,9))+at(300,96,rose(wash,foil),1.18)),
    card('Pink Disco','Get ready to dance','301335 ffd6f9 ff5bd7 8e58b4','canopy','bold',
      line('M300 0V43',ink,4)+dot(300,119,81,wash,ink,3)+oval(300,119,43,81,'none',ink)+oval(300,119,81,41,'none',ink)+line('M219 119H381M300 38V200',ink,3)+mirror(burst(101,90))+sparkleBand()),
    card('Gilded Carriage','An enchanted celebration','fff1ca 6a3f16 b47728 f4c765','footer','italic',
      at(300,639,oval(0,0,95,67,wash,foil,5)+oval(0,0,50,67,paper,foil,4)+line('M-153 9Q-153 68 -61 55H61Q151 68 151 9',foil,8)+heart(0,-74,.89))+mirror(at(216,706,dot(0,0,44,paper,foil,4)+rays(16,0,42)))+frame(15)),
    card('Neon Promenade','It’s her big night','251447 fde9fb 38e9e0 fb40a4','poster','bold',
      corners(line('M25 172V26H222',wash,9)+line('M43 187V44H252',foil,5))+at(300,93,gem(foil,wash),1.6)+burst(300,679,.81,wash)),
    card('Cherry Blossom','A beautiful new chapter','fff7fa 562343 b64d77 f2abc4','right','serif',
      line('M0 651Q72 266 33 156L237 0',ink,6)+series(10,i=>at(i>6?45+(i-6)*46:39,i>6?138-(i-6)*43:600-i*73,blossom(wash,foil,5),.74,i*25))+at(476,693,blossom(wash,foil,5))),
    card('Sapphire Jewel','A night in her honor','012865 e5f4ff abc5fc 1c65bd','diamond','deco',
      both(series(7,i=>at(51+i*83,42+i%2*59,gem(),.78)))+frame(20)+frame(29,ink,1)),
    card('Silk Corset','Celebrate with us','fde6eb 702144 b14768 eca3b5','split','italic',
      rect(0,0,143,760,wash)+series(7,i=>at(70,i*116,line('M-43 0L43 116M43 0L-43 116',paper,11)+dot(-43,0,8)+dot(43,0,8)))+at(70,117,bow(ink),.79)),
    card('Daisy Pop','It’s time to celebrate','f5ffad 342143 9a3dde f99bd6','left','playful',
      series(9,i=>at(569,17+i*94,blossom(i%2?wash:foil,ink,6),.88,i*13))+at(101,91,blossom(wash,ink,6),1.14)+rect(77,648,238,18,foil))
  ],
  corporate: [
    card('Summit','You’re invited to join us','122e49 ecf7ff 74d9f0 337c9e','footer','modern',
      fill('M0 677L163 533L376 733L521 553L600 653V760H0Z',wash)+fill('M0 760L211 612L316 703L387 651L600 760Z')+line('M50 62H258',foil,7)),
    card('Boardroom','You are invited','f2f2ed 23282a a7824c d3d7d5','left','serif',
      rect(0,0,27,760,ink)+rect(32,0,4,760,foil)+rect(79,73,110,27,foil)+rect(79,651,451,2,ink)),
    card('Connected','A gathering of ideas','241b5b eceafb b29afd 56529f','canopy','modern',
      series(14,i=>at(i*46,93+64*Math.cos(i),line(`M0 0L46 ${64*(Math.cos(i+1)-Math.cos(i))}`,foil,3)+dot(0,0,i%3?8:17,wash,ink,2)))+rect(0,731,600,29,foil)),
    card('Quarterly','You’re invited','ebfafa 013633 087e70 9debc9','split','bold',
      rect(0,0,135,760,ink)+series(9,i=>rect(0,64+i*78,27+(i*59)%104,45,i%2?foil:wash))+rect(181,643,204,6,foil)),
    card('Executive Dinner','We request the pleasure of your company','22201d fdf0cb c7954b 70573a','center','serif',
      frame(28,foil,1)+both(mirror(line('M80 16V67H16M97 16V85H16',foil,4)))+at(300,91,seal(at(0,0,shell(),.46),foil,paper),.86)),
    card('Launch Sequence','Be part of the launch','ff631f 12131b fff4e1 941600','poster','bold',
      both(series(7,i=>line(`M${i*96-77} 22l65 51l-65 51`,i%2?ink:foil,26)))),
    card('Metropolis','An exclusive invitation','f7f5f0 152f4c 4276ba 87a9c6','footer','modern',
      skyline(ink)+rect(0,0,600,46,foil)+rect(0,52,600,7,wash)),
    card('Blueprint','Save the date','00399a ffffff 8fc8fb 4176c7','right','mono',
      mirror(series(23,i=>line(`M0 ${i*35}H45`,wash)))+both(series(18,i=>line(`M${i*35} 0V117`,wash)))+frame(33,foil,1)+at(461,83,dot(0,0,44,'none',ink)+line('M-64 0H64M0 -63V63',ink))),
    card('The Forum','Join the conversation','fbf9eb 212717 508b41 a4c458','ticket','bold',
      both(rect(0,0,600,108,ink)+series(6,i=>dot(49+i*100,55,37,i%2?foil:wash))+series(26,i=>rect(i*24,123,13,3,ink)))),
    card('Signal','An invitation to connect','0f1816 f1ffee 8afd6e 36875c','left','mono',
      both(series(54,i=>rect(i*12,80-54*Math.cos(i*.14)**2,5,108*Math.cos(i*.14)**2+3,i%2?foil:wash)))),
    card('Perspective','You’re invited to join us','eaeaff 1b185c 625dcf b3b1ff','arch','modern',
      series(8,i=>arch(4+i*4.7,i%2?foil:wash,5))+dot(300,116,22,ink)),
    card('Leadership Circle','A special invitation','eafff9 0c3736 029588 78e7cb','crest','serif',
      both(at(300,74,series(8,i=>dot(-53+i*15,0,45,'none',i%2?ink:foil,2))))+frame(18,foil,1))
  ],
  graduation: [
    card('The Alma Mater','Honoring our graduate','122842 fbf0ce e7b958 2d5272','canopy','serif',
      frame(21,foil,2)+wreath(300,203,1.2)+at(300,95,cap())+line('M123 673H477',foil,3)),
    card('Diploma Day','A graduation celebration','fffbf1 601f18 a7814e efdabc','crest','italic',
      both(line('M0 22H600M0 34H600',ink,4))+at(300,99,rect(-103,-25,206,50,wash,7,foil)+oval(101,0,8,25,paper,foil)+at(0,0,bow(ink),.53),1,-12)),
    card('Varsity','Let’s cheer for our grad','fef6de 1c324e bd292c e6ccb0','poster','bold',
      both(rect(0,0,600,58,ink)+rect(0,69,600,17,foil)+series(5,i=>star(143+i*79,31,18,paper)))),
    card('Tassel Time','The tassel was worth it','4a185f f8e8ff f2c857 8c3faa','split','playful',
      rect(0,0,130,760,wash)+line('M68 0V265',foil,11)+dot(68,269,22)+fill('M46 290L15 530Q68 548 121 530L89 290Z')+series(6,i=>line(`M${48+i*8} 306L${30+i*15} 527`,ink,2))),
    card('Sky High','Hats off to the graduate','cff3fd 183d66 124e8a 37749a','canopy','bold',
      series(4,i=>at(82+i*143,75+i%2*73,cap(),.78,i%2?22:-14))+sparkleBand('#ffffff')+band(ink)),
    card('Commencement','Join us in honoring our graduate','f5f5eb 234233 91784a dedcca','arch','serif',
      arch(18,ink,3)+arch(29,foil,1)+at(300,89,seal(at(0,0,cap(),.54),foil,paper),1.03)+both(mirror(line('M28 309H64M28 320H64M34 321V440M57 321V440',ink,3)))),
    card('Cap & Confetti','Our grad did it','30152f ffedf1 e77b94 993444','medallion','playful',
      sparkleBand()+at(300,78,cap(),1.22,4)+both(series(13,i=>at(i*48,33+i*37%93,rect(-5,-11,10,22,i%2?ink:foil),1,i*67)))),
    card('Next Chapter','Turning the page','fcecd7 512321 ac4d35 d7a259','footer','serif',
      series(4,i=>at(300,736-i*48,rect(-179+i*15,-42,351-i*31,42,i%2?ink:foil,11)+rect(-146+i*15,-36,21,30,wash)+line('M-80 -22H88',paper,3),1,i%2?2:-3))+at(300,76,cap())),
    card('Golden Ticket','You’re on the guest list','fdcd3e 201b16 96331a fff5cf','ticket','mono',
      both(series(20,i=>dot(i*32,0,11,ink))+series(60,i=>rect(48+i*8.5,38,i%5+1,55,ink))+line('M0 119H600',foil,3))),
    card('The Honor Roll','Celebrating a milestone','8a122c fef4dc f8c04b 6e0f24','right','deco',
      ribbon(89,-16)+at(89,76,seal(star(0,0,35),foil,paper),1.01)+mirror(line('M32 12V748M44 12V748',foil,2))+line('M282 674H503',foil,5)),
    card('Bright Future','Our graduate is going places','122d31 e4ffff fcad55 41968d','footer','modern',
      dot(301,672,101,foil)+at(301,672,rays(44,110,142,foil))+fill('M0 609L277 715L600 586V760H0Z',wash)+fill('M260 760L301 682L343 760Z',ink)+at(300,86,cap(),.88)),
    card('Grad Bash','Time to celebrate','ebdfff 421968 772cb3 cfb2f5','left','bold',
      both(series(13,i=>rect(50*i,i%2*50,50,50,i%3?foil:wash)))+at(497,111,cap(),.83,8))
  ]
};

function cap() {
  return line('M-53 0V33Q0 9 53 33V0',foil,2,wash)+line('M-90 -9L0 -43L90 -9L0 19Z',foil,2,wash)
    +line('M0 -10L71 -4V31',foil,4)+fill('M71 21L60 56H82Z')+dot(0,-9,6);
}
