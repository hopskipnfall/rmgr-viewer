// Pikachu's poses for the ledge, grabs, throws, being held and specials (see ../actionSkeletons.ts).
import type { ActionSkeleton } from "../actionSkeletons.js";

/** Pikachu, then the Smash Remix versions of the same fighter. */
const IDS = [0x09, 0x17, 0x2d, 0x32];
/** Without the polygon Pikachu, whose moves here differ. */
const NOT_POLYGON = [0x09, 0x2d, 0x32];

const PIKACHU_JOINTS =
  "pelvis,chest,neck,head_top,face_front,l_shoulder,l_hand,l_hand_tip,r_shoulder,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe,tail1,tail_tip,ear1_base,ear1_tip,ear2_base,ear2_tip";

export const PIKACHU_ACTIONS: readonly ActionSkeleton[] = [
  {
    // Hanging from the ledge: catching it and waiting. The hands are on the stage's corner.
    characterIds: IDS,
    actionStateIds: [0x54, 0x55],
    poseFrame: 30,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,-49,160;0,0,-64,228;1,0,-48,268;2,0,-80,370;2,0,17,329;2,-1,-64,157;5,-1,-47,133;6,-1,-43,158;2,1,24,285;8,1,43,314;9,1,42,288;0,-1,-64,125;11,-1,-61,66;12,-1,-77,9;13,-1,-79,-52;0,1,-4,170;15,1,14,116;16,1,-24,52;17,1,-19,-9;0,0,-112,115;19,0,-248,-183;2,0,-117,325;21,0,-221,370;2,0,-42,367;23,0,-38,405",
  },
  {
    // Grab, while the grab box is out.
    characterIds: IDS,
    actionStateIds: [0xa6],
    frames: [7, 7],
    poseFrame: 7,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,100,175;0,0,130,242;1,0,171,283;2,0,198,390;2,0,293,312;2,-1,214,214;5,-1,250,218;6,-1,223,194;2,1,220,222;8,1,255,223;9,1,228,201;0,-1,108,156;11,-1,48,157;12,-1,-29,157;13,-1,-84,128;0,1,109,157;15,1,49,147;16,1,-26,135;17,1,-79,102;0,0,6,166;19,0,-215,438;2,0,181,367;21,0,87,425;2,0,182,368;23,0,88,419",
  },
  {
    // Holding a grabbed fighter.
    characterIds: IDS,
    actionStateIds: [0xa7, 0xa8],
    poseFrame: 3,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,-24,175;0,0,-48,244;1,0,-13,290;2,0,25,393;2,0,112,307;2,-1,53,240;5,-1,88,236;6,-1,60,223;2,1,60,238;8,1,92,232;9,1,58,223;0,-1,-6,167;11,-1,49,181;12,-1,101,128;13,-1,116,188;0,1,-5,167;15,1,53,178;16,1,108,126;17,1,116,183;0,0,-86,104;19,0,93,-18;2,0,6,373;21,0,-17,479;2,0,7,373;23,0,-16,481",
  },
  {
    // Being held by another fighter, who decides where. The same whoever holds.
    characterIds: IDS,
    actionStateIds: [0xab, 0xac],
    poseFrame: 4,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,2,110;0,0,27,179;1,0,39,236;2,0,19,344;2,0,74,302;2,-1,-25,163;5,-1,-48,148;6,-1,-16,164;2,1,108,186;8,1,116,186;9,1,130,180;0,-1,11,92;11,-1,26,42;12,-1,-48,57;13,-1,-25,7;0,1,12,92;15,1,-28,51;16,1,-103,54;17,1,-91,-6;0,0,-91,94;19,0,-351,330;2,0,-34,309;21,0,-143,341;2,0,74,327;23,0,33,395",
  },
  {
    // Forward throw, the whole of it.
    characterIds: IDS,
    actionStateIds: [0xa9],
    poseFrame: 11,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,291,436;0,0,227,470;1,0,174,488;2,0,64,493;2,0,120,509;2,-1,159,373;5,-1,143,344;6,-1,163,372;2,1,226,586;8,1,211,618;9,1,238,599;0,-1,296,401;11,-1,349,372;12,-1,416,335;13,-1,427,286;0,1,323,477;15,1,360,504;16,1,404,449;17,1,438,465;0,0,294,359;19,0,150,625;2,0,86,431;21,0,-4,376;2,0,91,550;23,0,6,594",
  },
  {
    // Back throw, the whole of it.
    characterIds: IDS,
    actionStateIds: [0xaa],
    poseFrame: 22,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,-33,163;0,0,36,140;1,0,93,127;2,0,203,126;2,0,150,15;2,-1,56,52;5,-1,65,20;6,-1,54,38;2,1,60,48;8,1,71,16;9,1,55,31;0,-1,-51,154;11,-1,-30,100;12,-1,-79,45;13,-1,-47,-9;0,1,-51,153;15,1,-72,97;16,1,-131,50;17,1,-102,-4;0,0,-51,256;19,0,-395,181;2,0,177,137;21,0,256,218;2,0,178,136;23,0,266,207",
  },
  {
    // Thunder Jolt, from the frame it comes out through the follow-through.
    characterIds: NOT_POLYGON,
    actionStateIds: [0xde, 0xdf],
    frames: [22, 40],
    poseFrame: 25,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,64,166;0,0,126,127;1,0,168,87;2,0,246,164;2,0,288,50;2,-1,149,42;5,-1,167,14;6,-1,141,24;2,1,148,22;8,1,160,-11;9,1,142,8;0,-1,43,159;11,-1,24,101;12,-1,0,29;13,-1,59,6;0,1,47,162;15,1,19,109;16,1,-17,42;17,1,35,8;0,0,69,260;19,0,-43,595;2,0,221,161;21,0,250,271;2,0,220,146;23,0,248,255",
  },
  {
    // Thunder, waiting for the bolt.
    characterIds: NOT_POLYGON,
    actionStateIds: [0xe1, 0xe5],
    poseFrame: 16,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,3,115;0,0,2,189;1,0,15,245;2,0,-1,354;2,0,106,321;2,-1,-22,224;5,-1,-26,251;6,-1,-5,224;2,1,86,215;8,1,101,241;9,1,107,219;0,-1,-11,102;11,-1,5,73;12,-1,-54,31;13,-1,-31,-7;0,1,44,101;15,1,99,79;16,1,61,29;17,1,110,-10;0,0,-71,68;19,0,-284,458;2,0,-32,327;21,0,-77,430;2,0,19,326;23,0,14,433",
  },
  {
    // Thunder striking Pikachu, while he has a hitbox.
    characterIds: NOT_POLYGON,
    actionStateIds: [0xe2, 0xe6],
    frames: [1, 10],
    poseFrame: 4,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,2,115;0,0,2,189;1,0,13,245;2,0,-5,354;2,0,103,323;2,-1,-23,224;5,-1,-27,252;6,-1,-5,225;2,1,85,215;8,1,100,242;9,1,106,220;0,-1,-12,102;11,-1,-7,69;12,-1,-62,22;13,-1,-28,-2;0,1,43,101;15,1,93,74;16,1,50,23;17,1,106,-4;0,0,-73,69;19,0,-281,461;2,0,-35,327;21,0,-85,427;2,0,16,326;23,0,7,432",
  },
  {
    // Quick Attack, travelling, at the game's scale. The game turns him to the way he goes;
    // this is him going level.
    characterIds: NOT_POLYGON,
    actionStateIds: [0xe9, 0xec],
    poseFrame: 2,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,-47,224;0,0,28,193;1,0,89,171;2,0,166,243;2,0,239,158;2,-1,32,155;5,-1,21,149;6,-1,32,137;2,1,42,137;8,1,72,117;9,1,43,131;0,-1,-67,229;11,-1,-120,244;12,-1,-187,263;13,-1,-223,233;0,1,-74,210;15,1,-124,189;16,1,-213,189;17,1,-255,160;0,0,-43,298;19,0,-126,575;2,0,137,235;21,0,149,326;2,0,139,227;23,0,127,316",
  },
];
