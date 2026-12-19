import {type Locator} from '@playwright/test';

// Read the user's visible output canvas, not the transient offscreen buffer.
export function previewPixels(screen: Locator) {
  return screen.evaluate((canvas: HTMLCanvasElement) => {
    const g=canvas.getContext('2d')!;
    const {data}=g.getImageData(0,0,canvas.width,canvas.height);
    const colors=new Set<number>();
    let opaque=0;
    for(let i=0;i<data.length;i+=244){
      if(data[i+3]!==255)continue;
      opaque++;
      colors.add((data[i]<<16)|(data[i+1]<<8)|data[i+2]);
    }
    return {opaque,colors:colors.size};
  });
}
