import '@fontsource/noto-sans-sc/400.css';
import '@fontsource/noto-sans-sc/700.css';
let ready;
export function prepareMotionFonts(){
 return ready??=Promise.all([400,700].map(weight=>document.fonts.load(weight+' 32px "Noto Sans SC"','动态字体 科技声光电波 数据电阻电容充放电曲线 界面动画专业工作室 信号粒子逐帧电荷装置 蒙版人物标签 ABC 0123456'))).catch(error=>{ready=null;throw error});
}
export async function prepareMotionText(motion){
 await prepareMotionFonts();
 const text=motion.layers.flatMap(l=>[l.title,l.subtitle]).join('').slice(0,8000);
 if(text)await Promise.all([400,700].map(weight=>document.fonts.load(weight+' 32px "Noto Sans SC"',text)));
}
