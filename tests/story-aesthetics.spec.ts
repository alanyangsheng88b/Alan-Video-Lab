import {test, expect} from '@playwright/test';
for(const {name,width,height} of [{name:'desktop',width:1366,height:768},{name:'mobile landscape',width:844,height:390},{name:'mobile portrait',width:390,height:844}]){
test('GaN storyboard finds any shot without moving content · '+name,async({page})=>{
 test.setTimeout(90000); // Real WebGL hydration plus fourteen user actions; assertions keep their original limits.
 await page.setViewportSize({width,height});
 await page.goto('/?studio=home');
 await page.getByRole('button',{name:'新建科普视频',exact:true}).click();
 await page.getByRole('link',{name:'进入工作台并开始文案'}).click();
 const guide=page.getByRole('dialog',{name:'七步制作科普视频'});
 await guide.getByRole('button',{name:'GaN',exact:true}).click();
 await guide.getByRole('button',{name:/^预览(?:本地模板)?分镜草稿$/}).click();
 await guide.getByRole('button',{name:'加入时间轴',exact:true}).click();
 const cards=guide.locator('#guideCards [data-shot]');
 await expect(cards).toHaveCount(8);
 const before=await page.evaluate(()=>JSON.stringify((window as any).alanEditor.describe().clips));
 const next=guide.getByRole('button',{name:'下一个镜头',exact:true});
 const prev=guide.getByRole('button',{name:'上一个镜头',exact:true});
 await expect(next).toBeVisible({timeout:4500});
 expect((await next.boundingBox())?.height).toBeGreaterThanOrEqual(44);
 await expect(prev).toHaveAttribute('aria-disabled','true');
 await expect(guide.locator('#guideShotPosition')).toHaveText('1 / 8');
 await next.focus();
 for(let i=2;i<=8;i++){
  await next.press('Enter');
  await expect(guide.locator('#guideShotPosition')).toHaveText(i+' / 8');
  await expect(cards.nth(i-1)).toHaveAttribute('aria-pressed','true');
 }
 await expect(next).toBeFocused();
 await expect(next).toHaveAttribute('aria-disabled','true');
 await expect(cards.last()).toBeInViewport({ratio:.95});
 await next.press('Enter');
 await expect(guide.locator('#guideShotPosition')).toHaveText('8 / 8');
 for(let i=7;i>=1;i--)await prev.click();
 await expect(cards.first()).toHaveAttribute('aria-pressed','true');
 await expect(cards.first()).toBeInViewport({ratio:.95});
 expect(await page.evaluate(()=>JSON.stringify((window as any).alanEditor.describe().clips))).toBe(before);
});
}
