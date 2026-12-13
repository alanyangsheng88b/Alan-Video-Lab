// Original, illustrative TO-220-style geometry, not a manufacturer's package
// drawing or electrical pinout. All lengths are mm, +Y up, +Z front.
// The model layer validates dimensions and provides the reviewed parameters.
export function mosfetParts({ bodyWidth:w, bodyHeight:h, bodyDepth:d,
                              leadLength, leadPitch, holeDiameter }) {
  const box = (center, size, op = 'add') => ({ op, shape:'box', center, size });
  const part = (id, name, color, ...primitives) => ({
    id, name, color, visible:true, kind:primitives.length === 1 ? 'box' : 'boolean', primitives
  });

  // Rear heat spreader and die meet exactly. Only subtraction tools overrun
  // exterior faces so the boolean engine need not resolve coplanar cuts.
  const tabDepth = 0.6, dieDepth = 0.4, over = 0.2;
  const tabWidth = w - 0.8, tabBase = -h/2 + 0.75, tabTop = h/2 + 6;
  const rear = -d/2, frontTab = rear + tabDepth;
  const dieWidth = 3.6, dieHeight = 3.4;
  const tabSlot = box([0, (tabBase + h/2 + over)/2, rear + (tabDepth-over)/2],
                      [tabWidth, h/2 - tabBase + over, tabDepth + over], 'cut');
  const diePocket = box([0, 0, frontTab + (dieDepth-over)/2],
                        [dieWidth, dieHeight, dieDepth + over], 'cut');
  const hole = {
    op:'cut', shape:'cylinder', axis:'z', center:[0, h/2 + 3, rear + tabDepth/2],
    diameter:holeDiameter, height:tabDepth + 2*over
  };
  const lead = (index) => box([index*leadPitch, -(h+leadLength)/2, 0], [0.82,leadLength,0.48]);

  return [
    part('body','环氧塑封体','#303947',box([0,0,0],[w,h,d]),tabSlot,diePocket),
    part('tab','金属散热片','#BAC6D0',box([0,(tabBase+tabTop)/2,rear+tabDepth/2],
         [tabWidth,tabTop-tabBase,tabDepth]),hole),
    part('die','硅芯片','#277DC5',box([0,0,frontTab+dieDepth/2],[dieWidth,dieHeight,dieDepth])),
    part('gate','栅极 G','#D4DCE4',lead(-1)),
    part('drain','漏极 D','#D4DCE4',lead(0)),
    part('source','源极 S','#D4DCE4',lead(1))
  ];
}
