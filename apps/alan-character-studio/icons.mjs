// Compact 24-unit icon set. All labels remain accessible outside the vectors.
const paths={
 captureStudio:'M3 6h13v12H3Zm13 4 5-3v10l-5-3M6 9h3m-3 6h3',

 director:'M10 4q1.5 7 8 8-6.5 1-8 8-1.5-7-8-8 6.5-1 8-8ZM19 2v5m-2.5-2.5h5M19 17v5m-2.5-2.5h5',
 tracks:'M3 5h18M3 12h18M3 19h18M7 3v4m10 3v4M9 17v4',
 prev:'M5 5v14M19 5 8 12l11 7Z',next:'M19 5v14M5 5l11 7-11 7Z',
 adjust:'M3 7h8m6 0h4M3 17h3m6 0h9M11 4h6v6h-6ZM6 14h6v6H6Z',
 copy:'M8 9h12v12H8ZM16 5V3H4v12h1',
 paste:'M8 5H4v16h16V5h-4M8 3h8v4H8ZM8 12h8M8 16h6',
 trash:'M3 6h18m-14 0 1 15h8l1-15M9 6V3h6v3m-5 4v7m4-7v7',
 box:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M8 8h8v8H8Z',
 plus:'M5 12h14m-7-7v14',minus:'M5 12h14',
 mirror:'M12 2v20M8 5v14H2ZM16 5v14h6Z',
 rig:'M12 8v6m-6-5 6-1 6 1m-6 5-4 5m4-5 4 5M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 9a2 2 0 1 0-4 0 2 2 0 0 0 4 0ZM22 9a2 2 0 1 0-4 0 2 2 0 0 0 4 0ZM8 20a1 1 0 1 0-2 0 1 1 0 1 0 2 0ZM18 20a1 1 0 1 0-2 0 1 1 0 1 0 2 0Z',
 model:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10M7 5l9 5',
 wardrobe:'M8 3 2 6l2 6 3-1v10h10V11l3 1 2-6-6-3a4 4 0 0 1-8 0Z',
 face:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM8 9.5v1M16 9.5v1M8 15q4 4 8 0',
 motion:'M16 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM3 10l5-4 6 3 3 3 4-2m-8-1-3 5-3 6-5 1m8-7 5 2 2 5',
 render:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
 assets:'M3 6l9-4 9 4-9 4ZM3 11l9 4 9-4M3 16l9 5 9-5',
 undo:'M9 5 3 11l6 6M3 11h11a7 7 0 0 1 7 7v1',
 redo:'m15 5 6 6-6 6m6-6H10a7 7 0 0 0-7 7v1',
 save:'M4 3h12l5 5v13H3V3ZM8 3v6h8V3m-9 18v-7h10v7',
 publish:'M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6',
 download:'M12 3v12m5-5-5 5-5-5M4 16v4h16v-4',
 orbit:'M6 8C-2 11 1 17 12 17s14-6 6-9m-1 6-5 3 4 4M12 11V3',
 capture:'M3 7h4l2-3h6l2 3h4v13H3Zm13 6a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
 reset:'M3 4v6h6M4 9a9 9 0 1 1 .5 8',
 start:'M6 5v14M19 5 9 12l10 7Z',play:'M6 4v16l13-8Z',pause:'M8 5v14m8-14v14',
 loop:'M4 11V8q0-2 2-2h13l-3-3m3 3-3 3M20 13v3q0 2-2 2H5l3 3m-3-3 3-3',
 key:'m12 2 10 10-10 10L2 12ZM8 12h8m-4-4v8',chevron:'m6 9 6 6 6-6',check:'M5 12l5 5L20 7',
 eye:'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 off:'M3 3l18 18M3 12q2-4 4-5m4-2q7-1 11 7l-3 4M3 12q5 8 13 6M10 10q-3 5 4 5',
 cross:'M6 6l12 12M18 6 6 18',cap:'M3 14v-2a8 8 0 1 1 16 0v3M3 14l11-2 8 4q-2 2-6 2Zm11-2q0-6-3-8',
 shorts:'M5 4h14l2 15-7 1-2-7-2 7-7-1ZM5 8h14M8 8l-4 5m12-5 4 5',
 leftShoe:'M3 13v5h18v-3q0-2-4-3l-7-6q-2 4-6 2ZM3 15h18m-11-4 2-2m1 4 2-2',
 rightShoe:'M21 13v5H3v-3q0-2 4-3l7-6q2 4 6 2ZM21 15H3m11-4-2-2m-1 4-2-2',
 pose:'M14 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM3 8l9 2 9-2M12 10v4l-5 7m5-7 5 7',
 inspect:'m14 14 7 7M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
 arrow:'M4 12h16m-6-6 6 6-6 6',lock:'M5 10h14v11H5Zm3 0V7a4 4 0 0 1 8 0v3',
 history:'M2 5v6h6M3 10a9 9 0 1 1 2 8m7-11v5l3 2',
 scissors:'M2 5h20M2 12h20M2 19h20',
}
paths.shirt=paths.wardrobe
export function icon(key){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v)
 const path=document.createElementNS(svg.namespaceURI,'path')
 path.setAttribute('d',paths[key]||paths.model)
 svg.append(path);return svg
}
