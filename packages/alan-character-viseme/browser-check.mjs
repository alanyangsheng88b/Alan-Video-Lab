// Call on a fresh local desktop Studio page after the verified model loads.
// Synthetic tone, not speech; this checks wiring only, not phonetic accuracy.
import assert from 'node:assert/strict'

export function wavFixture(){
  const hz=16000, samples=hz*2
  const b=Buffer.alloc(44+2*samples)
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8)
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22)
  b.writeUInt32LE(hz,24);b.writeUInt32LE(hz*2,28)
  b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36)
  b.writeUInt32LE(b.length-44,40)
  for(let i=0;i<samples;i++)b.writeInt16LE(Math.round(720*Math.sin(2*Math.PI*220*i/hz)),44+2*i)
  return {name:'studio-preview-test.wav',mimeType:'audio/wav',buffer:b}
}

export async function checkVoice(page){
  await page.locator('#tools [data-tab=face]').click()
  const panel=page.locator('.voice-panel')
  await panel.locator('textarea').fill('八秒，出发！')
  await panel.locator('input[type=file]').setInputFiles(wavFixture())
  await panel.getByText(/已连接.*studio-preview-test/).waitFor()
  await panel.getByRole('button',{name:'生成口型关键帧'}).click()
  const select=panel.locator('select').first()
  const count=await select.locator('option').count()
  assert.ok(count>6)
  assert.match(await select.locator('option').last().innerText(),/2\.000/)
  await select.selectOption('1')
  await panel.getByLabel('强度（%）').fill('64')
  await panel.getByLabel('发音形状').selectOption('oh')
  await panel.getByRole('button',{name:'应用到这一帧'}).click()
  assert.equal(await panel.getByLabel('强度（%）').inputValue(),'64')
  assert.equal(await panel.getByLabel('发音形状').inputValue(),'oh')
  await page.locator('#play').click()
  await page.waitForFunction(()=>parseFloat(document.querySelector('#time').textContent)>.4)
  await page.locator('#play').click()
  await panel.getByRole('button',{name:'移除配音'}).click()
  assert.equal(await panel.locator('select').first().locator('option').count(),count)
  return {mouthKeys:count,fixture:'2s mono 16 kHz synthetic WAV',audioAlignment:'duration estimate'}
}
