// Ness's poses for the ledge, grabs, throws, being held and specials (see ../actionSkeletons.ts).
import type { ActionSkeleton } from "../actionSkeletons.js";

/** Ness, then the Smash Remix versions of the same fighter. */
const IDS = [0x0b, 0x19, 0x25];

const NESS_JOINTS =
  "pelvis,neck,head_top,face_front,l_shoulder,l_elbow,l_hand,l_hand_tip,r_shoulder,r_elbow,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe";

export const NESS_ACTIONS: readonly ActionSkeleton[] = [
  {
    // Hanging from the ledge: catching it and waiting. The hands are on the stage's corner.
    characterIds: IDS,
    actionStateIds: [0x54, 0x55],
    poseFrame: 30,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,3,157;0,0,4,232;1,0,-143,378;1,0,-22,387;1,-1,-10,218;4,-1,13,252;5,-1,32,283;6,-1,31,317;1,1,17,209;8,1,36,244;9,1,53,275;10,1,63,294;0,-1,-9,138;12,-1,-8,81;13,-1,-9,15;14,-1,35,-23;0,1,8,132;16,1,9,74;17,1,8,5;18,1,49,-29",
  },
  {
    // Grab, while the grab box is out.
    characterIds: IDS,
    actionStateIds: [0xa6],
    frames: [7, 7],
    poseFrame: 7,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,46,141;0,0,57,218;1,0,28,429;1,0,130,359;1,-1,88,197;4,-1,125,206;5,-1,158,215;6,-1,190,247;1,1,19,196;8,1,57,195;9,1,91,194;10,1,115,208;0,-1,64,120;12,-1,88,68;13,-1,45,13;14,-1,103,4;0,1,21,119;16,1,-14,74;17,1,-55,19;18,1,-9,0",
  },
  {
    // Holding a grabbed fighter.
    characterIds: IDS,
    actionStateIds: [0xa7, 0xa8],
    poseFrame: 3,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-4,141;0,0,7,218;1,0,43,425;1,0,95,323;1,-1,38,197;4,-1,79,205;5,-1,115,212;6,-1,146,243;1,1,-31,196;8,1,7,197;9,1,40,198;10,1,63,214;0,-1,14,120;12,-1,55,80;13,-1,45,11;14,-1,103,2;0,1,-29,119;16,1,-21,67;17,1,-62,12;18,1,-15,-4",
  },
  {
    // Being held by another fighter, who decides where. The same whoever holds.
    characterIds: IDS,
    actionStateIds: [0xab, 0xac],
    poseFrame: 4,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,0,157;0,0,-13,234;1,0,-70,435;1,0,17,388;1,-1,25,213;4,-1,-2,212;5,-1,1,180;6,-1,34,153;1,1,-44,212;8,1,-73,206;9,1,-50,198;10,1,-74,201;0,-1,22,136;12,-1,60,93;13,-1,53,24;14,-1,112,18;0,1,-21,135;16,1,-10,87;17,1,-58,39;18,1,-17,18",
  },
  {
    // Forward throw, for the whole action.
    characterIds: IDS,
    actionStateIds: [0xa9],
    poseFrame: 12,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-4,98;0,0,-5,176;1,0,43,370;1,0,75,257;1,-1,41,156;4,-1,79,143;5,-1,102,169;6,-1,103,213;1,1,-50,152;8,1,-41,133;9,1,-36,160;10,1,-33,191;0,-1,29,79;12,-1,80,52;13,-1,44,7;14,-1,85,-1;0,1,-34,73;16,1,-21,57;17,1,-61,6;18,1,-16,-4",
  },
  {
    // Back throw, for the whole action.
    characterIds: IDS,
    actionStateIds: [0xaa],
    poseFrame: 16,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-4,98;0,0,-3,177;1,0,26,378;1,0,39,269;1,-1,48,155;4,-1,79,146;5,-1,95,171;6,-1,101,216;1,1,-54,154;8,1,-72,145;9,1,-68,177;10,1,-68,217;0,-1,30,78;12,-1,75,45;13,-1,99,8;14,-1,109,-2;0,1,-36,75;16,1,-73,43;17,1,-106,6;18,1,-117,-2",
  },
  {
    // PK Fire, from the frame the spark appears through the follow-through.
    characterIds: IDS,
    actionStateIds: [0xe2, 0xe3],
    frames: [21, 40],
    poseFrame: 24,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,18,106;0,0,53,177;1,0,97,386;1,0,169,286;1,-1,43,160;4,-1,85,165;5,-1,122,169;6,-1,157,197;1,1,44,154;8,1,86,159;9,1,123,165;10,1,155,191;0,-1,26,80;12,-1,74,65;13,-1,111,11;14,-1,167,3;0,1,-13,97;16,1,-3,49;17,1,-66,24;18,1,-24,-1",
  },
  {
    // PK Thunder, steering the bolt.
    characterIds: IDS,
    actionStateIds: [0xe4, 0xe5, 0xe8, 0xe9],
    poseFrame: 30,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-6,131;0,0,17,192;1,0,134,270;1,0,106,155;1,-1,58,175;4,-1,89,157;5,-1,120,163;6,-1,115,188;1,1,-37,174;8,1,-60,167;9,1,-67,170;10,1,-45,196;0,-1,18,112;12,-1,62,74;13,-1,45,8;14,-1,103,0;0,1,-40,112;16,1,-56,77;17,1,-60,8;18,1,-75,0",
  },
  {
    // PK Thunder launching Ness. The game turns him to the way he flies; this is him unturned.
    // The Japanese game keeps the hitbox out longer.
    characterIds: IDS,
    actionStateIds: [0xe7, 0xec],
    frames: [1, 19],
    poseFrame: 7,
    counterOffset: 1,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-7,141;0,0,-17,219;1,0,-134,397;1,0,-13,378;1,-1,-28,193;4,-1,-64,193;5,-1,-96,193;6,-1,-128,222;1,1,0,201;8,1,-34,195;9,1,-63,191;10,1,-89,158;0,-1,-15,117;12,-1,-5,84;13,-1,-63,60;14,-1,-103,19;0,1,2,122;16,1,32,76;17,1,-12,34;18,1,-49,-9",
  },
  {
    // PSI Magnet, up.
    characterIds: IDS,
    actionStateIds: [0xed, 0xee, 0xef, 0xf1, 0xf2, 0xf3],
    poseFrame: 30,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-33,89;0,0,-29,167;1,0,-11,380;1,0,73,290;1,-1,4,146;4,-1,46,152;5,-1,82,157;6,-1,109,189;1,1,-65,145;8,1,-105,156;9,1,-108,190;10,1,-86,226;0,-1,-14,68;12,-1,43,68;13,-1,86,14;14,-1,144,2;0,1,-57,67;16,1,-68,65;17,1,-76,10;18,1,-87,-1",
  },
];
