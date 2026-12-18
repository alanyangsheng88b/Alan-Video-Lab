import type {Vector3} from 'three';
import type {Vec3, IKTarget} from '../alan-character-core/index.mjs';
export type Effector='LeftHand'|'RightHand'|'LeftFoot'|'RightFoot';
export type PoleName='LeftArmPole'|'RightArmPole'|'LeftLegPole'|'RightLegPole';
export type RotationLimits=[[number,number],[number,number],[number,number]];
/** Local XYZ incremental FK offsets in radians. Bind transforms always remain intact. */
export function rotationLimits(name:string):RotationLimits;
export function clampRotation(name:string,xyz:Vec3):Vec3;
export function poleFor(name:Effector):PoleName;
export function mirrorTargets(targets:Partial<Record<IKTarget,Vec3>>):Partial<Record<IKTarget,Vec3>>;
/** Actor-space points in metres. Returns the constrained bend plane's pole without changing the inputs. */
export function safePole(start:Vector3,end:Vector3,reference:Vector3,desired:Vector3,leg:boolean):{position:Vector3;limited:boolean};
