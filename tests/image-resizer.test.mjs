import test from 'node:test';
import assert from 'node:assert/strict';
import { pixelDimensions, fitRect, setJpegDpi, setPngDpi } from '../randomlytools/image-resizer-in-cm/resizer-core.mjs';

test('centimeters, millimeters and pixel units', () => {
  assert.deepEqual(pixelDimensions(3.5, 4.5, 'cm', 300), {width:413,height:531});
  assert.deepEqual(pixelDimensions(35, 45, 'mm', 300), {width:413,height:531});
  assert.deepEqual(pixelDimensions(400, 600, 'px', 96), {width:400,height:600});
});
test('rejects invalid dimensions and memory-heavy output', () => {
  for (const args of [[0,1,'cm',300], [-1,3,'cm',300], [NaN,3,'cm',300],
    [1,3,'mm',0], [1.2,3,'px',300], [8000,8000,'px',300],
    [10,10,'in',300], [1,1,'cm',1201]]) assert.throws(()=>pixelDimensions(...args));
});
test('contain, cover and stretch geometry', () => {
  assert.deepEqual(fitRect(400,200,413,531,'contain'),{x:0,y:162.25,width:413,height:206.5});
  assert.deepEqual(fitRect(200,100,100,100,'cover'),{x:-50,y:0,width:200,height:100});
  assert.deepEqual(fitRect(5,4,100,200,'stretch'),{x:0,y:0,width:100,height:200});
  assert.throws(()=>fitRect(1,1,1,1,'unknown'));
});
test('JPEG JFIF density insertion and replacement', () => {
  const jpeg=Uint8Array.of(255,216,255,217);
  const result=setJpegDpi(jpeg,300);
  assert.equal(result.length,22);
  assert.deepEqual([...result.slice(13,18)],[1,1,44,1,44]);
  const replaced=setJpegDpi(result,150);
  assert.equal(replaced.length,result.length);
  assert.deepEqual([...replaced.slice(13,18)],[1,0,150,0,150]);
  assert.throws(()=>setJpegDpi(new Uint8Array([1,2]),300));
});
test('PNG pHYs density insertion and replacement', () => {
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0ioAAAAASUVORK5CYII=','base64');
  const output=setPngDpi(png,300);
  assert.equal(output.length,png.length+21);
  assert.equal(Buffer.from(output).subarray(37,41).toString(),'pHYs');
  const dv=new DataView(output.buffer,output.byteOffset,output.byteLength);
  assert.equal(dv.getUint32(41),11811);
  assert.equal(dv.getUint32(45),11811);
  assert.equal(output[49],1);
  const updated=setPngDpi(output,150);
  assert.equal(updated.length,output.length);
  assert.equal(new DataView(updated.buffer).getUint32(41),5906);
  assert.throws(()=>setPngDpi(new Uint8Array([1,2]),300));
});
