import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'

const root=process.env.STUDIO_URL??'http://127.0.0.1:5173/'
const executablePath=process.env.CHROMIUM_EXECUTABLE_PATH||['/usr/bin/chromium','/usr/bin/google-chrome'].find(existsSync)
const browser=await chromium.launch({headless:true,executablePath})
const dir='coverage/compiler'
await mkdir(dir,{recursive:true})
const benchmarks=[
  ['pendulums','Create two pendulums of different lengths and compare their periods with synchronized graphs.'],
  ['earth-moon','Visualize Earth and Moon orbital motion with trajectories, labels and a moving camera.'],
  ['motor','Demonstrate a three-dimensional motor assembly through an exploded view and animated reassembly.'],
  ['molecule','Create an interactive molecular illustration with atoms, bonds, labels and rotation.'],
  ['projectiles','Compare projectile trajectories at different angles and display their ranges.'],
  ['waves','Visualize wave interference with adjustable frequencies.'],
  ['surface','Create a three-dimensional mathematical surface with cross sections.'],
  ['sculpture','Create a sculpture with three golden rings around a blue sphere above a stone pedestal.'],
]
const errors=[]
const page=await browser.newPage({viewport:{width:1440,height:900}})
page.on('pageerror',e=>errors.push(e.message))
const button=name=>page.getByRole('button',{name,exact:true})
const input=name=>page.getByLabel(name,{exact:true})
async function saveProject(name){
  await button('Project menu').click()
  const pending=page.waitForEvent('download')
  await button('Download project JSON').click()
  const file=dir+'/'+name+'.json'
  await (await pending).saveAs(file)
  return JSON.parse(await readFile(file,'utf8'))
}
async function prompt(text){
  await input('Edit with a prompt').fill(text)
  await button('Apply prompt').click()
  await input('Edit with a prompt').waitFor()
  await page.waitForFunction(()=>document.querySelector('[aria-label="Edit with a prompt"]').value==='')
}
async function video(name,format){
  await prompt('Turn this into a 1-second educational animation')
  await button('Export').click()
  const dialog=page.getByRole('dialog',{name:'Export scene'})
  await dialog.getByRole('button',{name:format,exact:true}).click()
  await dialog.getByLabel('Resolution').selectOption('720')
  await button(format==='PNG'?'Create PNG':'Render video').click()
  const link=dialog.getByRole('link',{name:/Download/i})
  await link.waitFor({timeout:120000})
  const pending=page.waitForEvent('download')
  await link.click()
  const file=dir+'/'+name+'.'+format.toLowerCase()
  await (await pending).saveAs(file)
  const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames,r_frame_rate:format=duration','-of','json',file]))
  const track=probe.streams[0]
  assert.equal(track.width,1280);assert.equal(track.height,720)
  if(format==='PNG')assert.equal(track.codec_name,'png')
  else{
    assert.equal(+track.nb_read_frames,30)
    assert.equal(track.r_frame_rate,'30/1')
    assert.ok(Math.abs(+probe.format.duration-1)<.005)
    assert.match(track.codec_name,format==='MP4'?/^h264$/:/^vp[89]$/)
    const pixels=execFileSync('ffmpeg',['-v','error','-threads','1','-i',file,'-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:100*1024*1024})
    const size=1280*720*3
    assert.equal(pixels.length,size*30)
    let changed=0
    for(let i=0;i<size*.88;i+=3)if(Math.abs(pixels[i]-pixels[i+29*size])>45)changed++
    // A closed loop can return to the initial pose, so compare midpoint as well.
    if(changed<100)for(let i=0;i<size*.88;i+=3)if(Math.abs(pixels[i]-pixels[i+15*size])>45)changed++
    assert.ok(changed>100,'Export should visibly animate the scene')
    for(let frame=0;frame<30;frame++){
      let dark=0,light=0,lavender=0
      const right=Math.floor(1280*.965),bottom=Math.floor(720*.965)
      for(let y=bottom-46;y<bottom;y++)for(let x=right-318;x<right;x++){
        const i=frame*size+3*(y*1280+x),r=pixels[i],g=pixels[i+1],b=pixels[i+2]
        if(r<45&&g<50&&b<60)dark++
        if(x>right-144&&r>215&&g>215&&b>220)light++
        if(r>115&&r<218&&g>107&&b>175&&b>r+24)lavender++
      }
      assert.ok(dark>3800&&light>250&&lavender>40,'Watermark missing on decoded frame '+frame)
    }
    console.log(name,track.codec_name,'30 decoded frames; watermark verified; changed pixels',changed)
  }
  await button('Close export').click()
}
try{
  await page.goto(root)
  console.log('Browser model availability:',await page.evaluate(async()=>globalThis.LanguageModel?.availability?.()??'API absent'))
  for(const [name,text] of benchmarks){
    await page.goto(root+'#home')
    await input('What do you want to simulate?').fill(text)
    await button('Generate scene').click()
    const canvas=input('Simulation viewport')
    await canvas.waitFor()
    await page.getByText('Saved locally',{exact:true}).waitFor()
    const p=await saveProject(name)
    assert.equal(p.version,2,name)
    assert.ok(p.scene||p.objects.length||p.composition.experiments.length)
    const before=await canvas.evaluate(c=>c.toDataURL())
    await input('Playhead').press('End')
    await page.waitForTimeout(180)
    const after=await canvas.evaluate(c=>c.toDataURL())
    if(['pendulums','earth-moon','motor','molecule','projectiles','waves'].includes(name)){
      if(before===after){
        await input('Playhead').press('Home')
        for(let i=0;i<10;i++)await button('Next frame').click()
        assert.notEqual(await canvas.evaluate(c=>c.toDataURL()),before,name+' playback must change')
      }
    }
    await input('Playhead').press('Home')
    for(let i=0;i<10;i++)await button('Next frame').click()
    await page.screenshot({path:dir+'/'+name+'.png',animations:'disabled'})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    if(name==='pendulums'){
      await prompt('Add another pendulum with twice the length')
      assert.equal((await saveProject('pendulums-edited')).composition.experiments.length,3)
      await button('Undo').click()
      assert.equal((await saveProject('pendulums-undo')).composition.experiments.length,2)
      await button('Redo').click()
      assert.equal((await saveProject('pendulums-redo')).composition.experiments.length,3)
    }
    if(name==='motor')await video('motor-reassembly','MP4')
    if(name==='sculpture'){
      await prompt('Change the visual style to cinematic')
      await prompt('Make the camera orbit the object')
      const edited=await saveProject('sculpture-edited')
      assert.deepEqual(edited.objects,p.objects)
      assert.equal(edited.style,'Cinematic')
      await video('sculpture-orbit','WebM')
      await video('sculpture-still','PNG')
      const url=page.url()
      await page.reload()
      await canvas.waitFor()
      assert.equal(page.url(),url)
      assert.equal((await saveProject('sculpture-reopened')).objects.length,p.objects.length)
      await page.setViewportSize({width:360,height:740})
      await page.screenshot({path:dir+'/sculpture-mobile.png'})
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    }
    console.log(name,'passed')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
