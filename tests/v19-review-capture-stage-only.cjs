// Diagnostic only. Drops every raw Playwright protocol line, including screenshot bytes.
const {performance}=require('node:perf_hooks');
const write=process.stderr.write.bind(process.stderr), pending=new Map();
let capture=0;
const print=value=>write('PW_CAPTURE_STAGE '+JSON.stringify(value)+'\n');
process.stderr.write=function(chunk,encoding,callback){
  const line=String(chunk);
  if(!line.includes('pw:protocol'))return write(chunk,encoding,callback);
  for(const row of line.split('\n')){
    if(!row.includes('pw:protocol'))continue;
    const sending=row.includes('SEND ►'), id=/"id"\s*:\s*(\d+)/.exec(row)?.[1];
    if(!id)continue;
    if(sending){
      const method=/"method"\s*:\s*"([^"]+)"/.exec(row)?.[1];
      const evaluating=method==='Runtime.evaluate'||method==='Runtime.callFunctionOn';
      const label=method==='Page.captureScreenshot'?'capture':method==='Page.getLayoutMetrics'?'layout':
        evaluating&&row.includes('document.fonts.ready')?'fonts':
        evaluating&&row.includes('__pwCleanupScreenshot')?'cleanup':null;
      if(!label)continue;
      if(label==='capture')capture++;
      const event={id,stage:label,ordinal:capture,at:performance.now()};
      pending.set(id,event);print({event:'sent',...event});
    }else{
      const stage=pending.get(id);
      if(stage){pending.delete(id);print({event:'reply',...stage,elapsedMs:Number((performance.now()-stage.at).toFixed(1)),browserError:/"error"\s*:\s*\{/.test(row)});}
    }
  }
  if(typeof encoding==='function')encoding();else if(typeof callback==='function')callback();
  return true;
};
process.on('exit',()=>{for(const stage of pending.values())print({event:'unanswered-at-process-exit',...stage,elapsedMs:Number((performance.now()-stage.at).toFixed(1))});});
