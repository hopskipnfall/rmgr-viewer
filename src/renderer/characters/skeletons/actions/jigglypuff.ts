// Jigglypuff's poses for the ledge, grabs, throws, being held and specials (see ../actionSkeletons.ts).
import type { ActionSkeleton } from "../actionSkeletons.js";

/** Jigglypuff, then the Smash Remix versions of the same fighter. */
const IDS = [0x0a, 0x18, 0x2e, 0x2f];

const JIGGLYPUFF_JOINTS =
  "body,head_top,face_front,l_shoulder,l_hand,l_hand_tip,r_shoulder,r_hand,r_hand_tip,l_foot,l_toe,r_foot,r_toe";

export const JIGGLYPUFF_ACTIONS: readonly ActionSkeleton[] = [
  {
    // Hanging from the ledge: catching it and waiting. The hands are on the stage's corner.
    characterIds: IDS,
    actionStateIds: [0x54, 0x55],
    poseFrame: 30,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,188;0,0,-52,321;0,0,118,249;0,-1,61,274;3,-1,87,324;4,-1,121,354;0,1,-110,196;6,1,-146,155;7,1,-162,113;0,-1,91,86;9,-1,134,-26;0,1,-47,45;11,1,-36,-77",
  },
  {
    // Grab, while the grab box is out.
    characterIds: IDS,
    actionStateIds: [0xa6],
    frames: [7, 7],
    poseFrame: 7,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,165,126;0,0,202,247;0,0,300,59;0,-1,261,197;3,-1,336,215;4,-1,395,227;0,1,61,174;6,1,4,160;7,1,-34,140;0,-1,178,54;9,-1,313,6;0,1,39,92;11,1,20,2",
  },
  {
    // Holding a grabbed fighter.
    characterIds: IDS,
    actionStateIds: [0xa7, 0xa8],
    poseFrame: 3,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,126;0,0,0,271;0,0,125,96;0,-1,137,112;3,-1,191,158;4,-1,228,192;0,1,-96,135;6,1,-164,105;7,1,-213,79;0,-1,40,45;9,-1,189,2;0,1,-90,45;11,1,-23,1",
  },
  {
    // Being held by another fighter, who decides where. The same whoever holds.
    characterIds: IDS,
    actionStateIds: [0xab, 0xac],
    poseFrame: 4,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,189;0,0,-80,328;0,0,150,237;0,-1,-43,264;3,-1,-75,229;4,-1,-99,192;0,1,-43,264;6,1,-75,229;7,1,-99,193;0,-1,-105,161;9,-1,-147,12;0,1,-105,161;11,1,-148,25",
  },
  {
    // Forward throw, the whole of it.
    characterIds: IDS,
    actionStateIds: [0xa9],
    poseFrame: 14,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,-34,264;0,0,-31,425;0,0,-161,230;0,-1,-30,264;3,-1,-44,308;4,-1,-68,347;0,1,-89,273;6,1,-148,316;7,1,-183,357;0,-1,31,165;9,-1,43,11;0,1,13,185;11,1,146,235",
  },
  {
    // Back throw, the whole of it.
    characterIds: IDS,
    actionStateIds: [0xaa],
    poseFrame: 18,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,409;0,0,-137,326;0,0,-51,558;0,-1,10,492;3,-1,25,547;4,-1,37,588;0,1,10,494;6,1,20,550;7,1,31,590;0,-1,104,437;9,-1,242,507;0,1,84,374;11,1,181,272",
  },
  {
    // Pound.
    characterIds: IDS,
    actionStateIds: [0xe6, 0xe7],
    frames: [13, 28],
    poseFrame: 18,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,3,155;0,0,84,341;0,0,-26,123;0,-1,-52,196;3,-1,-99,240;4,-1,-133,271;0,1,69,173;6,1,172,130;7,1,239,99;0,-1,20,55;9,-1,143,0;0,1,-89,129;11,1,-182,30",
  },
  {
    // Sing.
    characterIds: IDS,
    actionStateIds: [0xe8, 0xe9],
    frames: [29, 126],
    poseFrame: 45,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,-70,222;0,0,-95,388;0,0,20,194;0,-1,7,173;3,-1,3,150;4,-1,13,125;0,1,-156,186;6,1,-221,226;7,1,-269,262;0,-1,-18,119;9,-1,90,7;0,1,-107,113;11,1,-55,12",
  },
  {
    // Rest: its hitbox is out on one frame.
    characterIds: IDS,
    actionStateIds: [0xea, 0xeb],
    frames: [2, 2],
    poseFrame: 2,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,158;0,0,0,318;0,0,161,124;0,-1,69,244;3,-1,85,175;4,-1,109,123;0,1,-69,244;6,1,-78,174;7,1,-71,122;0,-1,-6,62;9,-1,132,4;0,1,-77,62;11,1,37,5",
  },
];
