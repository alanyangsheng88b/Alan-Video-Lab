/* Original synthetic test illustrations authored for independent QA.
 * Provenance: no external source material. Do not substitute for the
 * owner's specified yellow-hat, pinafore and bear image.
 * Keep sealed until adapter + parameters have been frozen.
 */
const sharp = require(process.env.SHARP_PATH || 'sharp');
const {createHash}=require('crypto');
const fs=require('fs');
const sha=b=>createHash('sha256').update(b).digest('hex');
const tests = [
 ['h31a',`<g stroke-linecap="round" stroke-linejoin="round" stroke="#392238" stroke-width="3">
 <path fill="#7e3f36" d="M112 172 Q62 110 123 69Q169 34 215 39Q315 31 330 116L307 241Q309 284 253 260L123 257 Q72 241 112 172Z"/>
 <path fill="#394777" d="M135 382L267 376L279 453L275 531L224 536L205 427L192 528L136 528Z"/>
 <path fill="#f4e2bd" d="M136 514Q143 510 181 516L188 548L132 553L109 558Q94 527 136 514Z M230 516L275 514 Q320 532 304 554L228 553Z"/>
 <path fill="#eb7445" d="M103 546L186 539L187 551L105 558Z M228 542L306 544L305 555L228 554Z"/>
 <path fill="#bf6947" d="M92 350Q56 393 85 404Q102 421 122 372ZM296 353Q333 340 342 389Q333 419 306 382Z"/>
 <path fill="#058e93" d="M147 240Q81 244 60 368L112 380L144 317L134 390Q189 419 269 387L261 325L292 382L343 359Q307 236 254 240Z"/>
 <path fill="#ffebc2" stroke-width="2" d="M64 352L115 363L112 380L60 368Z M289 364L336 345L343 359L292 382Z"/>
 <path fill="#c97150" d="M170 200L232 198L232 260Q212 284 171 260Z"/>
 <ellipse fill="#cc744e" cx="110" cy="166" rx="24" ry="24"/>
 <ellipse fill="#cc744e" cx="293" cy="164" rx="24" ry="24"/>
 <path fill="#dc9369" d="M118 131Q105 66 216 63Q302 67 289 163C290 283 115 266 114 163Z"/>
 <path fill="#54282c" d="M104 156Q76 16 202 29Q327 22 301 150Q275 124 252 82Q221 131 140 128L162 101Q116 121 104 156Z"/>
 <path fill="#ffb02a" d="M90 123Q80 22 196 20Q300 10 310 97L304 110Q246 12 112 130Z"/>
 <g fill="#392238" stroke="none">
 <ellipse cx="162" cy="169" rx="13" ry="20"/><ellipse cx="243" cy="169" rx="13" ry="20"/></g>
 <g fill="white" stroke="none">
 <circle cx="166" cy="162" r="5"/><circle cx="247" cy="162" r="5"/></g>
 <path fill="none" stroke-width="5" d="M147 141Q159 132 177 139 M226 140Q241 132 259 140 M184 207Q202 222 222 206"/>
 <path fill="#feb329" d="M129 236Q160 270 267 233L273 265Q212 302 122 264Z"/>
 <path fill="#ffbe39" d="M209 274L235 249L260 334L229 350Z"/>
 <path fill="#ffecbb" stroke="none" d="M186 290L193 306L212 312L192 319L187 339L180 319L160 314L178 306Z"/>
 <path fill="#db5e42" d="M135 260L257 357L248 372L123 271Z"/>
 <path fill="#d95345" d="M226 353Q253 327 294 349L294 400Q253 427 215 399Z"/>
 <path fill="#f88148" d="M219 365Q254 329 293 348L296 368Q263 389 219 383Z"/>
 <circle fill="#fed577" cx="258" cy="377" r="6"/>
 </g>`],
 ['h31b',`<g stroke-linecap="round" stroke-linejoin="round" stroke="#162743" stroke-width="2.6">
 <path fill="#a84841" d="M164 391L189 388L171 535L143 532Z M211 390L238 387L255 533L226 535Z"/>
 <path fill="#255783" d="M143 510L176 511L175 558L105 558Q99 538 140 530Z M223 512L253 508L254 527Q308 537 297 556L231 555Z"/>
 <path fill="#f4cc95" d="M114 211Q95 243 83 284L112 303L144 223M248 211L286 314L310 303L284 200Z"/>
 <path fill="#f5c390" d="M115 289L89 276L62 344Q47 347 53 365Q76 380 82 346Z M307 287L282 298L304 352Q297 383 329 369Q340 360 328 346Z"/>
 <path fill="#af2c51" d="M167 165Q134 177 113 206L133 225L150 205L161 259Q135 289 103 405Q175 444 290 398Q258 281 234 259L248 203L262 230L287 212Q283 173 226 166Z"/>
 <path fill="#fbd980" d="M158 251L236 249L242 264L155 267Z"/>
 <path fill="none" stroke="#f4d375" stroke-width="6" d="M116 388Q175 422 277 383 M125 362Q170 392 271 363"/>
 <path fill="#f4c88d" d="M182 126L215 126L213 178L199 191L182 176Z"/>
 <path fill="#f4c88d" d="M135 89Q137 52 201 50Q266 55 255 110C256 170 141 174 139 108Z"/>
 <path fill="#25273a" d="M129 107Q104 28 185 27Q258 23 268 77L253 108L234 66L163 87L177 71Q139 83 129 107Z"/>
 <path fill="#3e5567" d="M116 72Q94 41 167 20Q256 3 283 64L253 70Q179 46 116 72Z"/>
 <path fill="#fc9e49" d="M112 64Q191 41 275 60L271 74Q193 62 117 78Z"/>
 <g fill="#162743"><circle cx="175" cy="106" r="6"/><circle cx="223" cy="105" r="6"/></g>
 <path fill="none" stroke-width="4" d="M163 92L178 91 M215 91L230 88 M186 133Q201 145 214 133"/>
 <g stroke-width="4" fill="none"><circle cx="173" cy="106" r="19"/><circle cx="225" cy="105" r="19"/><path d="M192 104L206 104M154 104L135 94M244 102L256 94"/></g>
 <path fill="#f4dcab" d="M157 173L171 158L199 187L223 160L244 173L224 210L200 189L179 212Z"/>
 <circle cx="200" cy="212" r="5" fill="#e9a645"/><circle cx="200" cy="232" r="5" fill="#e9a645"/>
 </g>`]
];
(async()=>{const manifest=[];for(const [id,body] of tests){
const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1160" viewBox="0 0 400 580">'+body+'</svg>');
const png=await sharp(svg).png({compressionLevel:9}).toBuffer();
fs.writeFileSync(id+'.png',png);manifest.push({id,pngSha256:sha(png),svgSha256:sha(svg)});}
const m=Buffer.from(JSON.stringify(manifest));fs.writeFileSync('sealed.json',m);console.log(sha(m));})();
