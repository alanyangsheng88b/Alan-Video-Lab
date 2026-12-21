// Mount the one existing professional character panel and its original
// native gallery/face/action routes. Commands and selected-clip state stay
// inside the existing Character Studio/editor interfaces.
export function mountOneCharacterTools({add,pop,tools,characterTools}){
 if(characterTools){tools.append(characterTools.panel);characterTools.refresh()}
 add('character-studio','人物、换装与精度',()=>pop('openCharacterStudio'));
 add('character-face','表情与口型',()=>pop('openFacePro'));
 add('character-motion','场景与动作库',()=>pop('openMotionLibrary'));
 return {refresh(){if(characterTools?.panel.isConnected)characterTools.refresh()}};
}
