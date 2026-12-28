// All motifs share a 120 × 80 artboard. Inline geometry keeps them portable
// when multiple cards appear on one page or are exported as standalone SVGs.
export function motif(category, variant, ink, accent, detail) {
  const style = Math.abs(Math.trunc(variant) || 0) % 12;
  const path = (d, fill = 'none', stroke = ink, width = 2.25) =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
  const line = (d, stroke = accent) => path(d, 'none', stroke, 1.65);
  const solid = (d, color = accent) => path(d, color, 'none', 0);
  const dot = (x, y, r, fill = accent) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const group = (transform, art) => `<g transform="${transform}">${art}</g>`;
  const pair = art => art + group('translate(120 0) scale(-1 1)', art);
  const star = (x, y, r, color = accent) => group(`translate(${x} ${y}) scale(${r / 10})`,
    solid('M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10Z', color));
  const gem = (x, y, w, h, color = accent) => group(`translate(${x} ${y})`,
    solid(`M0-${h}L${w} 0 0 ${h} -${w} 0Z`, color));

  function flower(x, y, scale, angle) {
    const petals = Array.from({ length: 6 }, (_, i) =>
      group(`rotate(${i * 60})`, path('M0 0C-11-14 11-14 0 0Z', detail, ink, 1.55))).join('');
    return group(`translate(${x} ${y}) rotate(${angle}) scale(${scale})`, petals + dot(0, 0, 3.3));
  }

  function illustration() {
    switch (category) {
      case 'wedding':
        // The gaps at opposite crossings let each band pass over its partner.
        return path('M55.9 20A21 21 0 1 0 63.7 26.3', 'none', ink, 3.5)
          + path('M64.1 58A21 21 0 1 0 56.3 51.7', 'none', accent, 3.5)
          + pair(line('M67 70Q37 71 23 49')
            + solid('M29 57Q19 57 18 46Q27 48 29 57ZM40 65Q26 67 22 59Q31 58 40 65ZM51 69Q40 78 32 71Q37 66 51 69Z'))
          + star(60, 10, 6);
      case 'engagement':
        return path('M53 30A21 21 0 1 0 67 30M55 35A16 16 0 1 0 65 35')
          + path('M42 17L50 8H70L78 17L60 34Z', detail)
          + line('M43 17H77M60 8L53 17L60 33L67 17Z', ink)
          + pair(line('M34 23L26 19M39 13L34 7M32 32L24 33'));
      case 'bridal':
        return pair(line('M66 72L47 28M60 56Q51 46 33 40M60 54Q59 36 47 16', ink)
          + solid('M49 49Q34 52 27 40Q40 37 49 49ZM37 33Q25 30 26 17Q38 22 37 33ZM50 23Q38 19 40 7Q52 11 50 23Z'))
          + flower(60, 17, 1.16, 12) + flower(43, 31, 1.23, -10)
          + flower(77, 31, 1.23, 10) + flower(60, 38, 1.04, 10)
          + pair(path('M60 56C29 40 38 69 60 56Q50 59 46 70', detail, ink, 1.85))
          + dot(60, 56, 3.5);
      case 'birthday':
        return [44, 60, 76].map(x => group(`translate(${x} 0)`,
          path('M-3 34V19H3V34', detail, ink, 1.8)
          + solid('M0 16C-8 15-2 9 1 4Q1 8 4 11Q6 16 0 16Z'))).join('')
          + path('M30 65V39Q30 33 36 33H84Q90 33 90 39V65Z')
          + path('M30 42Q36 49 42 42Q48 35 54 42Q60 49 66 42Q72 35 78 42Q84 49 90 42V39Q90 33 84 33H36Q30 33 30 39Z', detail)
          + line('M31 58H89M42 52L45 50M55 51L57 53M64 53L67 51M76 50L79 52')
          + path('M23 65H97L89 71H31Z', detail);
      case 'kids':
        return pair(line('M42 48Q41 55 60 66') + group('rotate(-22 38 31)',
          path('M38 50C18 44 18 15 38 15S58 44 38 50Z', detail)
          + line('M28 30Q28 25 33 22') + solid('M38 49L34 55H42Z', ink)))
          + line('M60 43Q66 53 60 66L57 75M55 65L64 68M65 64L55 68', ink)
          + path('M60 44C40 39 38 6 60 6S80 39 60 44Z', accent)
          + line('M50 23Q50 17 55 14', detail) + solid('M60 43L56 49H64Z', ink);
      case 'baby':
        return path('M57 8A31 31 0 1 0 89 51A29 29 0 0 1 57 8Z', detail)
          + path('M35 37Q39 43 44 37', 'none', ink, 1.9)
          + dot(43, 46, 3) + star(73, 25, 12) + star(88, 36, 6, ink)
          + star(90, 10, 5) + dot(61, 38, 1.9) + dot(66, 12, 1.45, ink);
      case 'reveal':
        return pair(path('M60 26C29 26 31-8 50 11Q55 16 60 26Z', detail)
          + line('M43 17Q49 16 57 25'))
          + path('M32 37H88V70H32ZM28 26H92V37H28Z')
          + path('M54 26H66V70H54Z', detail)
          + pair(line('M55 28Q51 47 39 51L46 52L47 57Q56 50 57 39'))
          + dot(60, 25, 5, ink) + dot(60, 25, 3.1, accent);
      case 'corporate':
        return pair(path('M60 7L88 23V55L60 71L60 56L75 47V31L60 22Z', detail)
          + line('M88 23L75 31M88 55L75 47', ink))
          + path('M60 29L69 34V44L60 49L51 44V34Z', accent)
          + line('M52 35L60 40L68 35M60 40V48', ink)
          + pair(line('M29 31V21L41 14M29 47V57L41 64'));
      case 'gala':
        return pair(path('M60 68L22 35L33 30L30 20L43 20L43 10L55 17Z', detail)
          + line('M60 68L33 30L43 30V20L55 31M60 68L43 30', ink)
          + path('M60 62L49 22L60 6', detail)
          + line('M25 47L47 65M29 58L43 69'))
          + gem(60, 32, 6, 23) + gem(60, 70, 3.2, 5, ink);
      case 'holiday':
        return pair(group('rotate(-6 60 43)',
          path('M57 44Q46 34 34 38Q37 31 26 26Q33 21 23 10Q37 18 42 11Q45 22 53 18Q50 30 60 31Z', detail)
          + line('M32 19Q50 30 58 43M40 26L40 20M46 31L39 32')))
          + path('M60 46Q59 58 50 64Q58 67 60 75Q62 67 70 64Q61 58 60 46Z', detail)
          + line('M60 52V67')
          + [[52, 45], [68, 45], [60, 54]].map(([x, y]) =>
            `<circle cx="${x}" cy="${y}" r="7.8" fill="${accent}" stroke="${ink}" stroke-width="1.9"/>`
            + dot(x - 2, y - 2, 1.9, detail)).join('');
      case 'graduation':
        return path('M36 34V53Q60 68 84 53V34Z', detail)
          + line('M37 47Q60 61 83 47')
          + path('M60 12L99 29L60 46L21 29Z', detail)
          + path('M60 29L91 35V52', 'none', accent, 2.5) + dot(60, 29, 3, ink)
          + path('M91 51Q88 53 87 65Q91 67 95 65Q94 53 91 51Z', accent, ink, 1.65)
          + dot(91, 51, 3, ink) + star(32, 13, 6) + star(25, 48, 5.5);
      case 'anniversary':
        return pair(group('rotate(16 42 39)',
          path('M32 10H52L50 31Q49 43 42 44Q35 43 34 31Z')
          + path('M33.2 23Q38 26 51 20L50 31Q49 43 42 44Q35 43 34 31Z', detail)
          + path('M42 44V65Q42 68 32 70H52Q42 68 42 65')
          + dot(41, 33, 1.65) + dot(45, 28, 1.35) + dot(39, 18, 1.45)))
          + star(60, 29, 5) + pair(line('M35 10L30 5M30 17L24 15'));
      case 'retirement':
        return path('M39 46A21 21 0 0 1 81 46Z', detail)
          + Array.from({ length: 11 }, (_, i) =>
            group(`rotate(${(i - 5) * 15} 60 46)`, line(i % 2 ? 'M60 19V10' : 'M60 19V15'))).join('')
          + path('M22 46H98M32 54H53M67 54H88M41 62H49M71 62H79')
          + line('M58 54H62M55 62H65M52 70H68')
          + path('M75 10Q81 9 84 15Q85 9 91 7M82 24Q87 21 91 25Q92 20 97 19', 'none', ink, 1.75);
      case 'quince':
        return pair(path('M35 44L40 22L52 37Z', accent)
          + path('M60 15Q47 59 25 29L34 59H60', detail)
          + dot(25, 29, 3.6) + dot(40, 22, 3)
          + line('M33 54H60M34 60V64H60', ink)
          + gem(43, 48, 2.7, 4))
          + gem(60, 10, 4.5, 7) + gem(60, 41, 7, 10, ink) + gem(60, 41, 4, 6, accent);
      case 'social':
        return path('M73 23A13 13 0 1 1 81 34', detail)
          + line('M85 23L95 15M85 23L82 11M90 27L96 30')
          + path('M26 23H94L60 52ZM60 52V65Q60 68 46 71H74Q60 68 60 65')
          + path('M36 33H84L60 52Z', detail)
          + path('M35 7L59 39', 'none', ink, 1.85)
          + group('rotate(-35 55 34)', path('M49 34A6 5 0 1 0 61 34A6 5 0 1 0 49 34Z', accent, ink, 1.7))
          + star(66, 13, 6);
      default:
        return pair(line('M61 71Q31 54 34 26M50 63Q36 60 22 49M51 62Q43 47 49 31', ink)
          + solid('M34 28Q24 23 32 12Q40 18 34 28ZM36 41Q24 40 22 28Q34 30 36 41ZM35 38Q32 29 42 24Q44 33 35 38ZM42 58Q30 68 20 56Q32 51 42 58ZM48 54Q46 44 55 41Q57 51 48 54Z'))
          + line('M60 27V70', ink)
          + flower(60, 22, 1.6, 0) + flower(39, 46, 0.85, -12) + flower(81, 46, 0.85, 12);
    }
  }

  function flourishes() {
    switch (style) {
      case 0: return star(12, 34, 7) + dot(17, 18, 1.7) + star(108, 20, 6) + dot(108, 43, 2);
      case 1: return pair(line('M14 30L6 25M14 40H3M14 50L6 55'));
      case 2: return pair(gem(12, 40, 5, 10) + gem(12, 22, 2.2, 4, ink) + gem(12, 58, 2.2, 4, ink));
      case 3: return pair(line('M19 61Q5 46 13 26')
        + solid('M12 49Q3 48 3 37Q11 39 12 49ZM11 35Q5 26 16 16Q20 29 11 35Z'));
      case 4: return star(11, 23, 9) + star(108, 53, 9) + star(9, 42, 4, ink) + star(111, 33, 4, ink);
      case 5: return pair(line('M3 40H11') + dot(16, 40, 1.95, ink));
      case 6: return pair(gem(14, 40, 4, 6) + line('M16 25L5 40L16 55'));
      case 7: return pair(dot(13, 30, 1.6) + dot(10, 40, 2.7) + dot(13, 50, 1.6));
      case 8: return star(12, 46, 8) + star(107, 29, 9, ink) + line('M11 28L7 24M104 47L110 50M15 59L10 64');
      case 9: return pair(line('M17 19Q1 40 17 61') + star(10, 40, 8));
      case 10: return pair(solid('M13 39Q3 36 6 23Q16 28 13 39ZM13 41Q3 44 6 57Q16 52 13 41Z'));
      case 11: return pair(star(12, 40, 10) + dot(12, 22, 1.25, ink) + dot(12, 58, 1.25, ink));
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" width="100%" height="100%" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${illustration()}${flourishes()}</svg>`;
}
