/** Input-only adapter; no network, commands or assignment to arbitrary paths. */
export function deviceEvent(value){
 if(!value||typeof value!=='object'||value.schema!=='alan.device.event/1'||
 typeof value.deviceId!=='string'||!/^[A-Za-z0-9._-]{1,64}$/.test(value.deviceId)||
 !Number.isSafeInteger(value.sequence)||value.sequence<0||
 !Number.isFinite(value.value)||value.value< -60||value.value>175||
 value.metric!=='temperature' || value.unit!=='C') throw new Error('设备事件无效：需要 alan.device.event/1 温度数据');
 const mode=value.value>=60?3:value.value>=45?2:value.value<=12?0:1;
 return {deviceId:value.deviceId,sequence:value.sequence,temperature:value.value,mode};
}
export function createDeviceAdapter(receive){
 const last=new Map();
 return value=>{
  const event=deviceEvent(value);
  if(event.sequence <= (last.get(event.deviceId)??-1))throw new Error('忽略重复或乱序的设备事件');
  if(last.size>=256&&!last.has(event.deviceId))throw new Error('会话已达到设备数量限制');
  last.set(event.deviceId,event.sequence);receive(event);return event;
 };
}
