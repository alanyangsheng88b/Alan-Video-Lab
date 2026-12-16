"""Optional V3.2 arm skin partition for a fitted, welded control cage.

Keep close-in-space trunk and distal limb influences separate. This is a
bounded full-figure heuristic, not a hand detector or finger rig. Ambiguous,
fused or incomplete input should be refused rather than rescaled.
"""
import heapq

import numpy as np


def surface_distance(points, adjacency, starts):
    if not len(starts):
        raise ValueError("No anchors for surface distance")
    distance = np.full(len(points), np.inf)
    heap = [(0., int(i)) for i in starts]
    distance[list(starts)] = 0
    heapq.heapify(heap)
    while heap:
        value, i = heapq.heappop(heap)
        if value > distance[i]:
            continue
        for j in adjacency[i]:
            step = float(np.linalg.norm(points[j]-points[i]))
            total = value + step
            if total < distance[j]:
                distance[j] = total
                heapq.heappush(heap,(total,j))
    return distance


def smooth(x, lo, hi):
    t = np.clip((x-lo)/(hi-lo), 0., 1.)
    return t*t*(3.-2.*t)


def arm_fences(points, adjacency, joints, height, names):
    """Cut weights by intrinsic distance from each hand to its shoulder.

    Locate anchors at the estimated *middle of the palm*, not the closest
    point to the wrist crease, then measure actual travel over the cage.
    Normalize the bounds by measured path length instead of a world-space
    radius or a fixed shoulder height.
    """
    if not np.isfinite(height) or height <= 0 or not np.isfinite(points).all():
        raise ValueError("Invalid cage coordinates or height")
    fence = np.ones((len(points),len(names)))
    rows = {}
    territory = np.zeros(len(points),dtype=bool)
    for side in ('Left','Right'):
        arm, elbow, hand, tip = [joints[side+s] for s in ('Arm','ForeArm','Hand','HandMiddle4')]
        palm = .40*hand + .60*tip
        lengths = np.linalg.norm(np.diff([arm,elbow,hand,palm],axis=0),axis=1)/height
        if min(lengths[:2]) < .045 or lengths[-1] < .003:
            raise ValueError("Indeterminate arm or palm scale")

        def anchors(q):
            distance = np.linalg.norm(points-q,axis=1)/height
            nearest = distance.min()
            if nearest > .09:
                raise ValueError("Arm anchor is too far from surface")
            return np.flatnonzero(distance <= nearest+.008)
        distances = surface_distance(points,adjacency,anchors(palm))/height
        reach = distances[anchors(arm)].min()
        bend = distances[anchors(elbow)].min()
        if (not np.isfinite(reach) or not .52*lengths.sum() < reach < 1.95*lengths.sum()
                or not .18*reach < bend < .86*reach):
            raise ValueError("Cannot isolate a reliable continuous arm surface")
        # A broad shoulder transition, narrower elbow and wrist transitions.
        hard = .5*(reach+bend)
        end = reach + .36*(reach-bend)
        sleeve = 1.-smooth(distances,hard,end)
        if np.any(territory & (sleeve > .999)):
            raise ValueError("Arm partitions overlap at high confidence")
        territory |= sleeve > .999
        a,b,c = [names.index(side+s) for s in ('Arm','ForeArm','Hand')]
        other = np.ones(len(names),bool)
        other[[a,b,c]] = False
        fence[:,other] *= (1.-sleeve)[:,None]
        # At the armpit, suppress torso-side arm weights. Free the constraint
        # smoothly as we move along the isolated sleeve towards the elbow.
        lateral = arm-joints['Spine2']
        width2 = np.dot(lateral,lateral)
        if width2 < (.035*height)**2:
            raise ValueError("No stable shoulder span")
        offset = (points-joints['Spine2'])@lateral/width2
        outside = smooth(offset,.40,1.20)
        mask = 1.-smooth(distances,hard,reach)*(1.-outside)
        fence[:,a] *= sleeve*smooth(distances,bend*.24,bend*.76)*mask
        fence[:,b] *= (1.-smooth(distances,bend+.30*(reach-bend),hard))*smooth(
            distances,.76*lengths[2],1.8*lengths[2])
        fence[:,c] *= 1.-smooth(distances,.54*bend,.88*bend)
        rows[side] = dict(armOnly=int(np.count_nonzero(sleeve==1)),
                          bodyOnly=int(np.count_nonzero(sleeve==0)),
                          reach=float(reach), palmToElbow=float(bend))
    return fence, rows


def constrained_diffuse(weights, adjacency, fence, passes=12):
    """Reapply spatial limits after diffusion, including on zero-width cuffs."""
    def normalize(w):
        result = w*fence
        mass = result.sum(1,keepdims=True)
        if (not np.isfinite(result).all() or np.any(result<0)
                or np.any(mass < 1e-12)):
            raise ValueError("Unsupported cage region or invalid arm constraint")
        return result/mass
    w = normalize(weights)
    # Smooth *once* through the blend zone. Multiplying the soft taper on
    # every pass makes a hard and strained armpit. Reapply only binary
    # exclusions so the hand cannot diffuse back into the waist.
    fence = fence > 0
    for _ in range(passes):
        avg = np.array([w[sorted(nb)].mean(0) if nb else w[i] for i,nb in enumerate(adjacency)])
        w = normalize(.40*w+.60*avg)
    return w
