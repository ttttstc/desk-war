// Pictograms for the battle screen. The words stay in the page for screen
// readers and tooltips; what is drawn is the sign (see .glyph in operations.css).
const eye='M12 5C6 5 3 12 3 12S6 19 12 19S21 12 21 12S18 5 12 5ZM12 9A3 3 0 1 0 12 15A3 3 0 1 0 12 9';
export const GLYPHS={
  drive:'M12 3A9 9 0 1 0 12 21A9 9 0 1 0 12 3M12 10A2 2 0 1 0 12 14A2 2 0 1 0 12 10M3.5 10L10 11.5M20.5 10L14 11.5M12 14V21',
  focus:'M12 8A4 4 0 1 0 12 16A4 4 0 1 0 12 8M12 2V6M12 18V22M2 12H6M18 12H22',
  map:'M3 6L9 3L15 6L21 3V18L15 21L9 18L3 21ZM9 3V18M15 6V21',
  turn:'M20 12A8 8 0 1 1 17 5.8M17 2V6.5H12.5',
  marquee:'M4 8V4H8M12 4H14M18 4H20V8M20 12V14M20 18V20H16M12 20H10M6 20H4V16M4 12V10',
  idea:'M9 18H15M10 21H14M12 3A6 6 0 0 0 8.5 13.9Q9 14.6 9 16H15Q15 14.6 15.5 13.9A6 6 0 0 0 12 3Z',
  health:'M2 12H7L10 5L14 19L17 12H22',
  scan:eye, smoke:'M6 15a4 4 0 1 1 0-8 6 6 0 0 1 11 1 4 4 0 1 1 0 7ZM5 19H19',
  feint:'M12 3V8M5 5L8 10M19 5L16 10M3 11L6 14M21 11L18 14M9 14L12 11L15 14M12 12V21',
  all:'M4 4H10V10H4ZM14 4H20V10H14ZM4 14H10V20H4ZM14 14H20V20H14Z',
  add:'M4 8V4H8M16 4H20V8M20 16V20H16M8 20H4V16M12 8V16M8 12H16',
  repair:'M14.5 5.5A4.5 4.5 0 0 0 9 11L3.5 16.5L7.5 20.5L13 15A4.5 4.5 0 0 0 18.5 9.5L15.5 12L12 8.5Z',
  radar:'M12 19V13M5 13A7 7 0 0 1 19 13M8.5 13A3.5 3.5 0 0 1 15.5 13M9 20H15',
  ammo:'M4 20V10Q4 6 6 4Q8 6 8 10V20ZM10 20V10Q10 6 12 4Q14 6 14 10V20ZM16 20V10Q16 6 18 4Q20 6 20 10V20Z'
};
export function sign(d,width=1.6){
  return 'url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="white" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round" d="'+d+'"/></svg>')+'")';
}
export function glyph(e,name){
  if(e.dataset.glyph===name)return;
  e.dataset.glyph=name;e.classList.add('glyph');e.style.setProperty('--glyph',sign(GLYPHS[name],1.9));
}
