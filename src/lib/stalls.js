/** @type {Record<string, { z: string, a: boolean }>} */
export const stalls = {
  P1:{z:'passage',a:true},P2:{z:'passage',a:true},P3:{z:'passage',a:true},
  P4:{z:'passage',a:true},P5:{z:'passage',a:true},P6:{z:'passage',a:true},
  C1:{z:'city',a:true},C2:{z:'city',a:true},C3:{z:'city',a:true},
  C4:{z:'city',a:true},C5:{z:'city',a:false},C6:{z:'city',a:true},
  C7:{z:'city',a:true},C8:{z:'city',a:true},C9:{z:'city',a:true},
  C10:{z:'city',a:true},C11:{z:'city',a:true},C12:{z:'city',a:true},
  C13:{z:'city',a:true},C14:{z:'city',a:true},C15:{z:'city',a:true},
  C16:{z:'city',a:true},C17:{z:'city',a:true},C18:{z:'city',a:true},
  C19:{z:'city',a:true},C20:{z:'city',a:true},C21:{z:'city',a:true},
  C22:{z:'city',a:true},C23:{z:'city',a:true},C24:{z:'city',a:true},
  C25:{z:'city',a:true},C26:{z:'city',a:true},C27:{z:'city',a:true},
  C28:{z:'city',a:true},C29:{z:'city',a:true},C30:{z:'city',a:true},
  C31:{z:'city',a:true},C32:{z:'city',a:true},C33:{z:'city',a:true},
  C34:{z:'city',a:true},C35:{z:'city',a:true},
  G1:{z:'grand',a:true},G2:{z:'grand',a:true},G3:{z:'grand',a:true},
  G4:{z:'grand',a:true},G5:{z:'grand',a:true},G6:{z:'grand',a:true},
  G7:{z:'grand',a:true},G8:{z:'grand',a:true},G9:{z:'grand',a:true},
  G10:{z:'grand',a:true},G11:{z:'grand',a:true},G12:{z:'grand',a:true},
  G13:{z:'grand',a:true},G14:{z:'grand',a:true},G15:{z:'grand',a:true},
  G16:{z:'grand',a:true},G17:{z:'grand',a:true},G18:{z:'grand',a:true},
  G19:{z:'grand',a:true},G20:{z:'grand',a:true},G21:{z:'grand',a:true},
  G22:{z:'grand',a:true},G23:{z:'grand',a:true},G24:{z:'grand',a:true},
  G25:{z:'grand',a:true},G26:{z:'grand',a:true},
  F1:{z:'food',a:true},F2:{z:'food',a:true},F3:{z:'food',a:true},
  F4:{z:'food',a:true},F5:{z:'food',a:true},F6:{z:'food',a:true},
  F7:{z:'food',a:true},F8:{z:'food',a:true},F9:{z:'food',a:true},
  F10:{z:'food',a:true},F11:{z:'food',a:true},F12:{z:'food',a:true},
  F13:{z:'food',a:true},F14:{z:'food',a:true},F15:{z:'food',a:true}
};


export const positions = {
  F1:[8,490,38,38],F2:[8,448,38,38],F3:[8,406,38,38],F4:[8,364,38,38],
  F5:[8,322,38,38],F6:[8,280,38,38],F7:[8,238,38,38],F8:[8,196,38,38],F9:[8,154,38,38],
  F10:[64,10,44,30],F11:[116,10,44,30],F12:[222,10,44,30],F13:[274,10,44,30],
  F14:[326,10,30,48],F15:[326,62,30,48],
  G3:[56,508,36,28],G2:[100,508,36,28],G1:[144,508,36,28],
  G4:[100,464,30,36],G5:[100,424,30,36],G6:[100,384,30,36],G7:[100,344,30,36],
  G8:[100,304,30,36],G9:[100,264,30,36],G10:[100,224,30,36],
  G11:[100,184,30,36],G12:[140,184,30,36],G13:[140,224,30,36],G14:[140,264,30,36],
  G15:[140,304,30,36],G16:[140,344,30,36],G17:[140,384,30,36],G18:[140,424,30,36],G19:[140,464,30,36],
  G26:[282,148,30,36],G25:[282,188,30,36],G24:[282,252,30,36],G23:[282,292,30,36],
  G22:[282,332,30,36],G21:[282,392,30,36],G20:[282,444,30,36],
  C35:[322,568,30,40],C34:[322,612,30,40],C33:[322,716,30,40],C32:[322,760,30,40],
  C1:[130,896,30,36],C2:[166,856,30,50],C3:[166,910,30,36],
  C4:[204,856,30,36],C5:[204,892,30,34],C6:[204,896,30,36],
  C7:[204,936,30,36],C8:[204,976,30,36],
  C22:[358,792,42,30],C21:[404,792,42,30],C20:[450,792,42,30],C19:[496,792,42,30],C18:[542,792,42,30],
  C17:[586,840,42,30],C16:[586,874,42,30],C15:[586,908,42,30],C14:[586,942,42,30],
  C23:[381,868,42,30],C24:[427,868,42,30],C25:[473,868,42,30],C26:[519,868,42,30],
  C30:[381,908,42,30],C29:[427,908,42,30],C28:[473,908,42,30],C27:[519,908,42,30],
  C9:[358,984,42,30],C10:[404,984,42,30],C11:[450,984,42,30],C12:[496,984,42,30],C13:[542,984,42,30],
  C31:[204,1024,42,30],
  P4:[130,1048,36,38],P3:[130,1090,36,38],P2:[130,1132,36,38],P1:[130,1174,36,38],
  P6:[210,1132,36,38],P5:[210,1174,36,38]
};


export const zones = [
  { id: 'food', name: 'Food Stalls', shortName: 'Food', range: 'F1–F15', apiName: 'Food Stalls' },
  { id: 'grand', name: 'Grand Tree', shortName: 'Grand Tree', range: 'G1–G26', apiName: 'Grand Tree District' },
  { id: 'city', name: 'City Arena', shortName: 'City Arena', range: 'C1–C35', apiName: 'City Arena' },
  { id: 'passage', name: 'Passage', shortName: 'Passage', range: 'P1–P6', apiName: 'Passage Area' },
];

export const zoneStalls = (zone) => Object.keys(stalls).filter((id) => stalls[id].z === zone.id);
export const capacity = Object.values(stalls).filter((stall) => stall.a).length;

export const landmarks = [
  ['Gate', 166, 10], ['Tree', 233, 85], ['Stairs', 188, 528],
  ['Stairs', 128, 622], ['Stairs', 128, 802], ['Entrance', 100, 1220],
  ['Stage', 390, 1090], ['Shops', 390, 640], ['Shops', 390, 740],
];
