#!/usr/bin/env python3
"""Re-sculpt V11.2 open-emotion correctives in pose space; no owner geometry bundled."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

import numpy as np
from scipy.interpolate import CubicSpline
from author_face import ROOT, Model, classify, require, rim_indices, smooth, surface_chart, G, O


def sculpt(model, poses):
    body = model.g['meshes'][0]
    face, lining = body['primitives']
    p, c = [model.array(part['attributes']['POSITION']) for part in (face, lining)]
    f = model.array(face['indices']).reshape(-1, 3)
    skin, wall = model.fields(body), model.fields(body, 1)
    grid, top, bot = rim_indices(p, c, skin['viseme_aa'], wall['viseme_aa'])
    head, _ = classify(p, f, skin)
    _, _, solve = surface_chart(p, f, head, skin['viseme_aa'], top, bot)
    # All sections and radii use mm on the one-metre, +Z-forward actor.
    x, y, z = (p * 1000).T
    X = x - .5*(x[top[0]] + x[top[-1]])
    h = y - np.interp(x, x[top], y[top])
    gate = head * smooth(50., 83., z) * (1-smooth(11., 27., abs(X)))
    lower = np.where(abs(h)<.0001, skin['viseme_aa'][:, 1] < -.004, h < 0.)
    lower[bot[1:-1]] = True
    lower[top] = False
    relief = solve(1.42)
    spread = solve(7.)
    t = np.linspace(0., 1., 15)[None, :, None]
    taper = np.array([1., .93, .65, .23, .07, 0., 0., 0., 0., 0., 0., .19, .56, .89, 1.])[None, :, None]
    def change(name, delta):
        # Transfer the exact same displacement to both lining margins.
        # Feather the motion into the vault; do not move teeth or tongue.
        q = np.zeros_like(c)
        q[grid[1:-1]] = taper * ((1-t)*delta[top[1:-1], None]+t*delta[bot[1:-1], None])
        # The commissure triangles fan into one pole. Carry their motion
        # through the return instead of stretching it to an immobile throat.
        distal = smooth(9., 14., abs(np.arange(1, 32)-16))[:, None, None]
        if name != O:
            q[grid[1:-1]] += distal*(1-taper)*((1-t)*delta[top[1:-1], None]+t*delta[bot[1:-1], None])
        q[grid[:, 0]] = delta[top]
        q[grid[:, -1]] = delta[bot]
        i = body['extras']['targetNames'].index(name)
        for part, fields, offset in [(face, skin, delta), (lining, wall, q)]:
            fields[name] += offset*.001
            model.write(part['targets'][i]['POSITION'], fields[name], True)
        for bank, edge in [(top, 0), (bot, -1)]:
            require(np.allclose(skin[name][bank], wall[name][grid[:, edge]], rtol=0, atol=1e-7),
                    'Oral margin detached: '+name)

    # A closed smile should roll through soft tissue rather than end
    # in a V at the centre. Use a common sealed field for both banks.
    close = head * smooth(56., 88., z) * (1-smooth(24., 51., abs(X)))
    close *= (1-smooth(4., 16., abs(h)))
    for side, sign in [('Left', 1.), ('Right', -1.)]:
        pull = close*smooth(-7., 7., sign*X)
        dx = .136*X
        dy = 1.9-3.7*smooth(0., 18., abs(X)) + 2.*smooth(19., 29., abs(X))
        dz = -.94*np.exp(-((abs(h)-2.1)/2.)**2)
        delta = spread(np.c_[dx, dy, dz]*pull[:, None])
        change('mouthSmile'+side, delta)

    # Different profiles for open laughter and rounded surprise. Unlike
    # moving a single chin point, the fit covers the full paired lip roll.
    # Sample using rest-space station so interpolation never jumps banks.
    stations = [-58, -49, -40, -31, -23, -16, -10, -6, -3, -1.5, 0, 1.5, 3, 6, 10, 17, 25, 36]
    profiles = {
        G: [53, 68, 84, 93, 98.2, 100.8, 102.4, 103.2, 104.3, 104.4, 103.6, 109.5, 110.2, 110.1, 110., 109.7, 109.2, 108],
        O: [53, 68, 84, 94, 100., 105.2, 108.3, 109.4, 110.4, 110.6, 109.8, 112.3, 113.2, 113.4, 113., 112., 110., 108],
    }
    for key, label in [(G, 'laugh'), (O, 'surprised')]:
        weights = poses[label]
        require(weights[key] == 1., 'Expected full-strength silent expression')
        pose = 1000*(p + sum(skin[k]*v for k, v in weights.items() if k in skin))
        high = profiles[key].copy()
        high[10] = 108.1 if key == G else 111.
        top_curve = CubicSpline(stations[10:], high[10:])(np.clip(h, 0., 36.))
        low_curve = CubicSpline(stations[:11], profiles[key][:11])(np.clip(h, -58., 0.))
        section = np.where(lower, low_curve, top_curve)
        radial = (.005 if key == G else .011)*X**2
        if key == G:
            # Slightly wider lower arch. Release the pointed lateral corner.
            dx = .055*X
            dy = -.6*smooth(14., 28., abs(X))
            mask = smooth(-35., -11., h)*(1-smooth(7., 23., h))*(1-smooth(30., 65., abs(X)))
        else:
            # Round the silhouette where the lip turns into the cheek.
            dx = .085*X*(1-smooth(14., 33., abs(X)))
            dy = (1-smooth(4., 29., abs(X)))*np.where(lower, .35, -4.48) - .95*smooth(14., 25., abs(X))
            mask = (1-smooth(4., 26., abs(h)))*(1-smooth(30., 59., abs(X)))
        lateral = spread(np.c_[dx,dy] * (mask*head*smooth(48., 79., z))[:, None])

        weight = gate*smooth(-52., -30., h)*(1-smooth(18., 34., h))
        adjustment = (section-radial-pose[:, 2])*weight
        if key == O:
            adjustment *= .82
        # Meet the rolling lower lip with an uninterrupted chin in depth.
        # Reduce the lip shoulder in a band away from the sewn seam.
        lip = np.exp(-((abs(h)-2.15)/1.72)**2)
        pad = np.exp(-((h+15.)/5.)**2)
        weight_x = (1-smooth(6., 21., abs(X)))*smooth(74., 88., z)*head
        adjustment -= weight_x*(1.85*lip+1.25*pad)
        dz = relief(adjustment[:, None])
        change(key, np.c_[lateral, dz])


def author(source, target, digest):
    src = Path(source).resolve(strict=True)
    dst = Path(target).absolute()
    require(dst.parent.resolve(strict=True)==dst.parent and not dst.is_symlink() and not dst.exists(),
            'Choose a new output with an existing real parent')
    require(not src.is_relative_to(ROOT) and not dst.is_relative_to(ROOT), 'Keep owner material outside the repository')
    require(src.is_file() and src.stat().st_size<20*1024*1024 and hashlib.sha256(src.read_bytes()).hexdigest()==digest,
            'Expected SHA-matched private source')
    model = Model(src)
    tags = model.g['asset'].get('extras', {})
    require(tags.get('alanCharacterRevision')==11 and tags.get('alanFaceStudy')==11 and
            not tags.get('alanSculptRevision') and len(model.g['skins'][0]['joints'])==65,
            'Expected original V11.2 character, not a derived sculpt')
    for entry in [model.g['asset'],model.g['meshes'][0]]+[n for n in model.g['nodes'] if n.get('mesh')==0]:
        entry.setdefault('extras', {})['alanSculptRevision'] = 113
    with tempfile.TemporaryDirectory(prefix='.expression-', dir=dst.parent) as name:
        draft = Path(name)/'draft.glb'
        model.dump(draft)
        cases = json.loads(subprocess.check_output(['node', str(Path(__file__).with_name('sample_oral.mjs')),
                                                    str(draft)], cwd=ROOT, timeout=40))
        require(len(cases)==670, 'Incomplete native poses')
        sculpt(model, {item['name']:item['weights'] for item in cases})
        checksum = model.dump(draft)
        draft.chmod(0o600)
        size = draft.stat().st_size
        require(size<=20*1024*1024, 'Editor byte ceiling exceeded')
        os.link(draft, dst)
    return {'tier':tags['alanLod'], 'sha256':checksum, 'bytes':size}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('target')
    parser.add_argument('--sha256',required=True)
    args = parser.parse_args()
    print(json.dumps(author(args.source, args.target, args.sha256)))
