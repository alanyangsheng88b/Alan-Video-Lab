const root = document.querySelector('#results')
const status = document.querySelector('#state')
function node(tag, value) {
  const n = document.createElement(tag)
  if (value) n.textContent = value
  return n
}
function urlFor(filename) {
  if (!/^[a-z0-9][a-z0-9.-]*$/i.test(filename)) throw new TypeError('Invalid asset name')
  return new URL(`./assets/${filename}`, location.href).href
}
const dialog = document.querySelector('#viewer')
const message = document.querySelector('#view-status')
const clips = document.querySelector('#clips')
let activeView
let activeLoad
dialog.addEventListener('close', () => {
  activeLoad?.abort()
  activeView?.dispose()
  activeView = null
})
async function showMesh(filename, expected, candidate = false) {
  const controller = new AbortController()
  activeLoad?.abort()
  activeLoad = controller
  message.textContent = '正在载入受保护的 GLB。'
  clips.replaceChildren(); clips.hidden = true
  dialog.showModal()
  try {
    const [renderer, response] = await Promise.all([
      import('./preview-webgl.mjs'),
      fetch(urlFor(filename), {mode:'same-origin', credentials:'same-origin', redirect:'error', cache:'no-store', signal:controller.signal})
    ])
    if (!response.ok) throw new Error('Asset unavailable')
    if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error('Missing digest')
    const blob = await response.blob()
    const sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), n => n.toString(16).padStart(2,'0')).join('')
    if (sha !== expected) throw new Error('Unexpected GLB bytes')
    const result = await renderer.makeMeshPreview(dialog.querySelector('canvas'), blob, {signal:controller.signal})
    if (controller.signal.aborted) result.dispose()
    else {
      activeView = result
      clips.hidden = false
      function selector(label,choices,callback){
        const field=node('label',label), select=node('select');
        select.setAttribute('aria-label',label)
        for(const [value,text] of choices){const o=node('option',text);o.value=value;select.append(o)}
        select.addEventListener('change',()=>callback(select.value));field.append(select);clips.append(field)
      }
      selector('视角',[['free','自由旋转'],['0','正面'],['45','45°'],['90','侧面'],['180','背面']],
       v=>v==='free'?result.reset():result.inspect(Number(v)))
      selector('灯光',[['neutral','中性棚灯'],['side','左侧方向光']],v=>result.lighting(v))
      message.textContent = candidate ? '实验绑定 · 可播放躯干及手臂，未通过数字人动画验收。' : '实际 GLB 网格已载入。'
      if (candidate && result.clips.length) {
        clips.hidden = false
        result.clips.forEach((name,i) => {
          const b = node('button',name.includes('wave')?'播放挥手':name.includes('explain')?'播放讲解':name.includes('digit')?'播放手指推断动作':'播放候选动作 '+(i+1))
          b.type='button'; b.addEventListener('click',()=>result.play(i)); clips.append(b)
        })
        const b = node('button','停止'); b.type='button'; b.addEventListener('click',()=>result.stop()); clips.append(b)
      }
    }
  } catch {
    if (!controller.signal.aborted) message.textContent = '这台设备未能打开 3D 视图。可以关闭并查看实渲染图，或下载 GLB。'
  }
}
try {
  const r = await fetch('./report.json', { credentials: 'same-origin' })
  if (!r.ok) throw new Error('Report unavailable')
  const report = await r.json()
  status.textContent = report.summary
  if (report.batch) {
    const source = document.querySelector('#report-link')
    const a = node('a','查看实测记录（JSON）')
    a.href = urlFor(report.batch)
    a.download = 'alan-v32-comparison-report.json'
    source.append(a)
    source.hidden = false
  }
  for (const row of report.cases) {
    const article = node('article')
    article.className = 'case'
    const b = node('p', row.metrics)
    b.className = 'metrics'
    article.append(node('h3', row.label), b)
    const gallery = node('div')
    gallery.className = 'gallery'
    for (const image of row.images) {
      const fig = node('figure')
      const img = node('img')
      img.loading = 'lazy'
      img.src = urlFor(image.filename)
      img.alt = image.label
      const full=node('a');full.href=img.src;full.target='_blank';full.rel='noopener';full.append(img)
      fig.append(full, node('figcaption', image.label))
      gallery.append(fig)
    }
    article.append(gallery, node('p', row.observation))
    for(const clip of row.videos??[]){
      const panel=node('figure'), video=node('video');panel.className='recording'
      video.controls=true;video.preload='metadata';video.playsInline=true
      video.src=urlFor(clip.filename);video.setAttribute('aria-label',clip.label)
      panel.append(video,node('figcaption',clip.label));article.append(panel)
    }
    const links = node('p')
    links.className = 'links'
    for (const file of row.files) {
      const link = node('a', file.label)
      link.href = urlFor(file.filename)
      link.download = file.filename
      links.append(link)
    }
    const models = row.models??(row.mesh?[{filename:row.mesh,sha256:row.sha256,label:'旋转看 3D'}]:[])
    for(const model of models){
      const open = node('button', model.label)
      open.type = 'button'
      open.addEventListener('click', () => showMesh(model.filename, model.sha256, model.motion===true))
      links.append(open)
      const dl=node('a','下载 '+model.label);dl.href=urlFor(model.filename);dl.download=model.filename;links.append(dl)
    }
    article.append(links)
    root.append(article)
  }
  if (/^[a-f0-9]{40}$/.test(report.commit)) {
    document.querySelector('#code').href = 'https://github.com/alanyangsheng88b/Alan-Video-Lab/tree/' + report.commit
  }
} catch {
  status.textContent = '暂时读取不到验收记录。这里没有启动生成任务，也不会用样图冒充运行结果。'
}
