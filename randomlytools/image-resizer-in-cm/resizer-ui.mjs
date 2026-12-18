import {pixelDimensions, fitRect, setJpegDpi, setPngDpi} from './resizer-core.mjs';

const $ = id => document.getElementById(id);
const file = $('ir-file'), width = $('ir-width'), height = $('ir-height'), unit = $('ir-unit');
const dpi = $('ir-dpi'), fit = $('ir-fit'), format = $('ir-format'), quality = $('ir-quality');
const button = $('ir-resize'), download = $('ir-download'), preview = $('ir-preview'), status = $('ir-status');
let source = null, sourceUrl = null, resultUrl = null, serial = 0, loadSerial = 0, loading = false, busy = false;
function say(message) { status.textContent = message; }
function releaseResult() {
  if (resultUrl) URL.revokeObjectURL(resultUrl);
  resultUrl = null; download.hidden = true; download.removeAttribute('href');
  preview.hidden = true; preview.removeAttribute('src'); $('ir-preview-message').hidden=false;
  $('ir-result').textContent = 'Your resized image will appear here.';
}
function clearSource() {
  if (sourceUrl) URL.revokeObjectURL(sourceUrl);
  sourceUrl = null; source = null;
  $('ir-original').textContent = 'No image selected.';
}
function readDimensions() {
  return pixelDimensions(Number(width.value),Number(height.value),unit.value,Number(dpi.value));
}
function update() {
  try {
    const d = readDimensions();
    $('ir-pixels').textContent = d.width+' × '+d.height+' pixels';
    const q = Number(quality.value);
    const qualityValid = format.value==='image/png' || (Number.isInteger(q) && q>=10 && q<=100);
    button.disabled = busy || loading || !source || !qualityValid;
    quality.setCustomValidity(qualityValid?'':'Choose quality from 10 to 100.');
  } catch(e) { $('ir-pixels').textContent=e.message; button.disabled=true; }
  quality.disabled = format.value === 'image/png';
}
for(const element of [width,height,unit,dpi,fit,format,quality]) element.addEventListener('input', () => {
  serial++; busy=false; releaseResult(); update();
  if(source) say('Settings changed. Select Resize image to create a new result.');
});
file.addEventListener('change', async () => {
  const request=++loadSerial; serial++; loading=true; busy=false; clearSource(); releaseResult(); update();
  const selected=file.files[0];
  if(!selected){loading=false;update();say('Choose an image to start.');return;}
  if(!['image/jpeg','image/png','image/webp'].includes(selected.type) || selected.size>25*1024*1024){
    say('Choose a JPG, PNG or WebP file of 25 MB or less.');loading=false;update();return;
  }
  const url=URL.createObjectURL(selected);
  try {
    const img=new Image(); img.src=url; await img.decode();
    if(request!==loadSerial){URL.revokeObjectURL(url);return;}
    if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>40000000) throw new Error('Choose an image of up to 40 megapixels.');
    source=img;sourceUrl=url;
    $('ir-original').textContent=img.naturalWidth+' × '+img.naturalHeight+' px · '+(selected.size/1024).toFixed(1)+' KB';
    say('Image ready. Check the target dimensions and resize.');
  } catch(e) { URL.revokeObjectURL(url); if(request===loadSerial)say(e.message||'This image could not be opened.'); }
  finally {if(request===loadSerial){loading=false;update();}}
});
button.addEventListener('click', async () => {
  if(!source||busy||loading)return;
  const request=++serial;busy=true;releaseResult();update();say('Resizing image…');
  let canvas;
  try {
    const dims=readDimensions(), resolution=Number(dpi.value), type=format.value, q=Number(quality.value)/100;
    canvas=document.createElement('canvas');canvas.width=dims.width;canvas.height=dims.height;
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image processing is unavailable in this browser.');
    if(type==='image/jpeg'){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,dims.width,dims.height);}
    const rect=fitRect(source.naturalWidth,source.naturalHeight,dims.width,dims.height,fit.value);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(source,rect.x,rect.y,rect.width,rect.height);
    const encoded=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Image encoding failed.')),type,q));
    if(encoded.type!==type)throw new Error('This browser cannot encode the selected format.');
    const bytes=await encoded.arrayBuffer();
    const output=new Blob([type==='image/png'?setPngDpi(bytes,resolution):setJpegDpi(bytes,resolution)],{type});
    if(request!==serial)return;
    resultUrl=URL.createObjectURL(output);
    preview.src=resultUrl;preview.hidden=false;$('ir-preview-message').hidden=true;download.href=resultUrl;download.download='resized-'+dims.width+'x'+dims.height+(type==='image/png'?'.png':'.jpg');download.hidden=false;
    $('ir-result').textContent=dims.width+' × '+dims.height+' px · '+resolution+' DPI · '+(output.size/1024).toFixed(1)+' KB';
    say('Image ready. Preview it before downloading.');
  }catch(e){if(request===serial)say(e.message||'Unable to resize this image. Try a smaller output.');}
  finally {if(canvas){canvas.width=canvas.height=1;}if(request===serial){busy=false;update();}}
});
$('ir-reset').addEventListener('click',()=>{
  serial++;loadSerial++;busy=false;loading=false;file.value='';clearSource();releaseResult();
  width.value='3.5';height.value='4.5';unit.value='cm';dpi.value='300';fit.value='contain';format.value='image/jpeg';quality.value='92';
  say('Choose an image to start.');update();
});
window.addEventListener('pagehide',event=>{if(!event.persisted){serial++;loadSerial++;clearSource();releaseResult();}});
update();
