'use strict';
const paths={
downloads:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
share:'M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2',
wave:'M2 10v4m5-9v14m5-17v20m5-15v10m5-8v6',
home:'M3 10q0-1 .7-1.5l7-5.8q1.3-1 2.6 0l7 5.8q.7.5.7 1.5v9q0 2-2 2h-4v-6q0-1-1-1h-4q-1 0-1 1v6H5q-2 0-2-2Z',
recent:'M3 11a9 9 0 1 1 2.4 7.2M3 5.5V11h5.5M12 7v5l3.5 2',
favorites:'M20.6 5.7a5.6 5.6 0 0 0-8 0L12 6.3l-.6-.6a5.6 5.6 0 0 0-8 8L12 22l8.6-8.3a5.6 5.6 0 0 0 0-8Z',
songs:'M9 18V5l12-2v13M9 9l12-2M9 18a3.4 2.8 0 1 1-6.8 0 3.4 2.8 0 1 1 6.8 0ZM21 16a3.4 2.8 0 1 1-6.8 0 3.4 2.8 0 1 1 6.8 0Z',
albums:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM5.7 12A6.3 6.3 0 0 1 12 5.7M18.3 12a6.3 6.3 0 0 1-6.3 6.3',
artists:'M15 7.5A4.5 4.5 0 1 1 6 7.5a4.5 4.5 0 1 1 9 0ZM2.8 21v-1.3A4.7 4.7 0 0 1 7.5 15h5.8a4.7 4.7 0 0 1 4.7 4.7V21M18 3.6a4.4 4.4 0 0 1 0 8M19.5 15.4a4.8 4.8 0 0 1 2.5 4.3V21',
library:'M4 3v18M9 3v18m4.5-17 6.3 16.5',
playlists:'M3 5h12M3 11h9M3 17h6m8 1V9l4-1m-4 10a3 2.6 0 1 1-6 0 3 2.6 0 1 1 6 0Z',
plus:'M5 12h14m-7-7v14',x:'M6 6l12 12m0-12L6 18',check:'m4 12 5.5 5.5L20 6.5',
search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15.7 15.7 21 21',
settings:'M10 2h4l.7 2.3 2 .9L19 4l2.5 3.2-1.4 2.2.5 2L23 13l-1.4 3.9-2.6.2-1.3 1.5v2.1L14 22l-1.7-1.7h-1L9.5 22l-3.6-1.8.1-2.3-1.3-1.3-2.4-.3L1 12.5l2.2-1.6.4-2L2.5 7 5 3.9l2.3 1.2 2-.8ZM15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 1 1 7.2 0Z',
play:'M6 4.4Q6 2 8.1 3.2l13 7.6q2 1.2 0 2.4l-13 7.6Q6 22 6 19.6Z',
pause:'M5 4q0-1 1-1h3.5q1 0 1 1v16q0 1-1 1H6q-1 0-1-1Zm8.5 0q0-1 1-1H18q1 0 1 1v16q0 1-1 1h-3.5q-1 0-1-1Z',
next:'M3 5q0-2.1 1.8-.9L15.5 11q1.7 1 0 2L4.8 19.9Q3 21 3 19ZM18 4q0-1 1-1h1q1 0 1 1v16q0 1-1 1h-1q-1 0-1-1Z',
shuffle:'M3 6h2.7C10.5 6 13 18 17.8 18H21m-3.6-3.6L21 18l-3.6 3.5M3 18h2.7C7.4 18 9 16.4 10 14.7m4-5.5C15 7.6 16.2 6 17.8 6H21m-3.6-3.5L21 6l-3.6 3.6',
repeat:'m15 2.6 3.5 3.5L15 9.6M3 11v-1a4 4 0 0 1 4-4h11m3 7v1a4 4 0 0 1-4 4H6m3 3.5L5.5 18 9 14.5',
queue:'M9 6h12M9 12h12M9 18h12M3 6h.5M3 12h.5M3 18h.5',
volume:'M11 4 5 9H2v6h3l6 5ZM15 8a5.7 5.7 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
mute:'M11 4 5 9H2v6h3l6 5Zm5 5 6 6m0-6-6 6',
lyrics:'M7 18H5q-2 0-2-2V5q0-2 2-2h14q2 0 2 2v11q0 2-2 2h-7l-5 4ZM8 8h8m-8 5h5',
eq:'M4 21v-8m0-6V3M12 21v-3m0-6V3M20 21V10m0-6V3M1 10a3 3 0 1 1 6 0 3 3 0 1 1-6 0Zm8 5a3 3 0 1 1 6 0 3 3 0 1 1-6 0Zm8-8a3 3 0 1 1 6 0 3 3 0 1 1-6 0Z',
expand:'M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5',
left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',down:'m5 9 7 7 7-7',up:'m5 15 7-7 7 7',
add:'M2 6h13M2 12h9M2 18h6m9-6v10m-5-5h10',edit:'m4 15 12-12q1-1 2 0l3 3q1 1 0 2L9 20l-6 1ZM14 5l5 5',
trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',moon:'M20 15a8.5 8.5 0 0 1-11-11 9 9 0 1 0 11 11Z'
};
function icon(name,size=20,fill=false){
const solid=['play','pause','prev','next'].includes(name);
const shape=name==='more'?'<g stroke="none" fill="currentColor"><circle cx="4" cy="12" r="1.85"/><circle cx="12" cy="12" r="1.85"/><circle cx="20" cy="12" r="1.85"/></g>':`<path ${name==='prev'?'transform="translate(24 0) scale(-1 1)"':''} d="${paths[name==='prev'?'next':name]}"/>`;
return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${solid||fill?'currentColor':'none'}" stroke="currentColor" stroke-width="${solid?0:name==='wave'?3.3:1.8}" stroke-linejoin="round" stroke-linecap="round">${shape}</svg>`
}

function brandMark(size=28){return '<img class="sonaMark" src="/art/sona-mark.png?v=54" alt="" width="'+size+'" height="'+size+'" aria-hidden="true">'}
