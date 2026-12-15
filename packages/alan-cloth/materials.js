// Simulation only. SI units, art-directed defaults, not laboratory textile data.
// Edge, bias angle (length-normalized) and curvature compliance: larger = softer.
// Tether frequency in rad/s controls recovery towards the changing skin pose.
const make = (density, thickness, friction, damping, stretch, shear, bend, tether) =>
  Object.freeze({density, thickness, friction, damping, stretch, shear, bend, tether})

export const MATERIALS = Object.freeze({
  shirt:  make(.18,.0014,.5, 14,.009,.034,.15,  58),
  shorts: make(.29,.0020,.4, 18,.005,.019,.065, 80),
  cap:    make(.32,.0028,.45,22,.002,.006,.008,125),
  shoe:   make(.58,.0032,.65,25,.001,.003,.004,160)
})
export const QUALITY = Object.freeze({
  low:    Object.freeze({hz:60, iterations:2, maxSteps:3, contactPasses:1}),
  medium: Object.freeze({hz:90, iterations:3, maxSteps:5, contactPasses:2}),
  high:   Object.freeze({hz:120,iterations:5, maxSteps:6, contactPasses:4})
})

export function materialSettings(name, overrides) {
  if (!Object.hasOwn(MATERIALS,name)) throw new RangeError('Unknown garment material')
  const settings={...MATERIALS[name]}
  for(const [key,value] of Object.entries(overrides)) {
    const minPositive=['density','thickness','tether'].includes(key)
    if(!Object.hasOwn(settings,key) || !Number.isFinite(value) || value<0 || value>1e5 ||
      (minPositive && value<1e-6) || (key==='thickness' && value>.1))
      throw new RangeError('Invalid physical parameter: '+key)
    settings[key]=value
  }
  return Object.freeze(settings)
}
