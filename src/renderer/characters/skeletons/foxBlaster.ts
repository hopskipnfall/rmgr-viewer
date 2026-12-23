/**
 * Fox's blaster in skeleton mode: his two aiming poses, and where the gun sits in his hand.
 *
 * The move hits nothing itself, so a pose shows while the gun is held out level on the target
 * rather than while a hitbox is out. Before and after (the draw and the flourish) he stands,
 * with the gun still in his hand as in the game. Firing again restarts the move from the draw.
 * Frames are numbered as in attackSkeletons.ts.
 */
import type { AttackSkeleton } from "./attackSkeletons.js";

const FOX_JOINTS =
  "pelvis,neck,head,head_top,face_front,l_shoulder,l_elbow,l_hand,l_hand_tip,r_shoulder,r_elbow,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe,tail1,tail2,tail_tip";

/** Fox, then Remix's polygon and J versions, which move alike. */
const FOXES = [0x01, 0x0f, 0x29];

export const FOX_BLASTER_SKELETONS: readonly AttackSkeleton[] = [
  {
    // On the ground: level from frame 14, the shot (with a kick upwards) on 26, lowered to
    // twirl from 30.
    characterIds: FOXES,
    actionStateId: 0xe1,
    firstActiveFrame: 14,
    lastActiveFrame: 29,
    poseFrame: 22,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,-90,180;0,0,-92,264;1,0,-97,279;2,0,-43,452;2,0,26,322;1,-1,-77,250;5,-1,-39,226;6,-1,6,241;7,-1,-22,270;1,1,-92,235;9,1,-51,217;10,1,7,248;11,1,21,293;0,-1,-51,154;13,-1,43,104;14,-1,69,11;15,-1,182,0;0,1,-87,164;17,1,-102,69;18,1,-139,15;19,1,-97,1;0,0,-96,141;21,0,-193,136;22,0,-304,114",
  },
  {
    // In the air: level from frame 7, the shot on 16, raised to twirl from 20.
    characterIds: FOXES,
    actionStateId: 0xe2,
    firstActiveFrame: 7,
    lastActiveFrame: 19,
    poseFrame: 14,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,0,240;0,0,-2,324;1,0,-7,339;2,0,47,512;2,0,116,382;1,-1,13,310;5,-1,54,287;6,-1,105,298;7,-1,82,318;1,1,-2,295;9,1,42,300;10,1,104,308;11,1,118,353;0,-1,39,214;13,-1,-6,118;14,-1,-47,30;15,-1,-46,-82;0,1,3,224;17,1,40,126;18,1,-18,55;19,1,72,42;0,0,-6,201;21,0,-100,208;22,0,-209,218",
  },
];

/** The fighters seen holding the gun. Polygon Fox has no gun model, so the game shows none. */
export const FOX_GUN_HOLDERS: readonly number[] = [0x01, 0x29];

/** The game's gun model from the side, barrel then grip, in the units of the joint holding it. */
export const FOX_GUN_SHAPE: readonly (readonly [number, number][])[] = [
  [
    [-72, -6],
    [60, -6],
    [60, -42],
    [-60, -42],
  ],
  [
    [-54, 36],
    [-21, 54],
    [0, -18],
    [-33, -24],
  ],
];

/**
 * The joint the gun hangs from (in his right hand), seen from the side: its position, then the
 * directions of its x and y axes, all as in the joint lists. Standing, the gun points mostly
 * across the view, so it looks short.
 */
export const FOX_GUN_GRIPS = {
  standing: [-19, 184, 0.039, -0.443, 0.978, 0.201],
  0xe1: [55, 269, 1, -0.001, -0.001, -1],
  0xe2: [152, 329, 1, 0.001, 0.001, -1],
} as const;
