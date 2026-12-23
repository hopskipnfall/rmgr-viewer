// Fox's poses for the ledge, grabs, throws, being held and specials (see ../actionSkeletons.ts).
import type { ActionSkeleton } from "../actionSkeletons.js";

/** Fox, then the Smash Remix versions of the same fighter. */
const IDS = [0x01, 0x0f, 0x29];

const FOX_JOINTS =
  "pelvis,neck,head,head_top,face_front,l_shoulder,l_elbow,l_hand,l_hand_tip,r_shoulder,r_elbow,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe,tail1,tail2,tail_tip";

export const FOX_ACTIONS: readonly ActionSkeleton[] = [
  {
    // Hanging from the ledge: catching it and waiting. The hands are on the stage's corner.
    characterIds: IDS,
    actionStateIds: [0x54, 0x55],
    poseFrame: 30,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,0,228;0,0,-54,292;1,0,-67,302;2,0,-133,469;2,0,-14,396;1,-1,28,333;5,-1,35,380;6,-1,45,447;7,-1,97,455;1,1,-108,219;9,1,-128,202;10,1,-135,149;11,1,-90,151;0,-1,20,186;13,-1,10,80;14,-1,3,-16;15,-1,32,-112;0,1,-42,209;17,1,-64,146;18,1,-57,69;19,1,-34,18;0,0,-11,198;21,0,-48,97;22,0,-94,-25",
  },
  {
    // Grab, while the grab box is out.
    characterIds: IDS,
    actionStateIds: [0xa6],
    frames: [7, 7],
    poseFrame: 7,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,120,210;0,0,158,283;1,0,158,299;2,0,253,447;2,0,287,306;1,-1,116,261;5,-1,70,272;6,-1,30,225;7,-1,55,175;1,1,191,261;9,1,239,257;10,1,307,251;11,1,315,216;0,-1,151,178;13,-1,136,75;14,-1,57,19;15,-1,168,-1;0,1,104,178;17,1,26,107;18,1,-45,42;19,1,7,-3;0,0,103,178;21,0,40,270;22,0,-57,326",
  },
  {
    // Holding a grabbed fighter.
    characterIds: IDS,
    actionStateIds: [0xa7, 0xa8],
    poseFrame: 3,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,0,225;0,0,14,308;1,0,12,324;2,0,97,483;2,0,141,342;1,-1,-6,286;5,-1,-46,272;6,-1,0,240;7,-1,41,225;1,1,40,286;9,1,88,280;10,1,150,270;11,1,143,238;0,-1,26,193;13,-1,80,102;14,-1,49,11;15,-1,160,-10;0,1,-7,193;17,1,-31,90;18,1,-66,17;19,1,-2,-6;0,0,-21,193;21,0,-133,210;22,0,-214,313",
  },
  {
    // Being held by another fighter, who decides where. The same whoever holds.
    characterIds: IDS,
    actionStateIds: [0xab, 0xac],
    poseFrame: 4,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,30,240;0,0,30,324;1,0,17,333;2,0,-52,500;2,0,85,443;1,-1,37,303;5,-1,5,273;6,-1,-39,230;7,-1,-18,178;1,1,37,303;9,1,5,273;10,1,-39,230;11,1,-18,178;0,-1,30,206;13,-1,-47,132;14,-1,-140,103;15,-1,-87,3;0,1,30,206;17,1,-47,132;18,1,-140,102;19,1,-104,23;0,0,-3,219;21,0,-116,235;22,0,-246,251",
  },
  {
    // Forward throw, the whole of it.
    characterIds: IDS,
    actionStateIds: [0xa9],
    poseFrame: 13,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,119,229;0,0,198,201;1,0,212,192;2,0,286,29;2,0,148,79;1,-1,190,256;5,-1,176,294;6,-1,157,348;7,-1,102,341;1,1,161,150;9,1,168,117;10,1,181,53;11,1,159,30;0,-1,98,203;13,-1,121,100;14,-1,31,65;15,-1,134,18;0,1,97,203;17,1,28,122;18,1,-36,49;19,1,44,3;0,0,80,233;21,0,35,338;22,0,1,361",
  },
  {
    // Back throw, for the whole action.
    characterIds: IDS,
    actionStateIds: [0xaa],
    poseFrame: 16,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,-30,180;0,0,29,121;1,0,44,126;2,0,220,86;2,0,96,7;1,-1,9,131;5,-1,18,84;6,-1,31,18;7,-1,32,2;1,1,9,131;9,1,19,84;10,1,32,17;11,1,33,2;0,-1,-61,195;13,-1,-131,275;14,-1,-194,349;15,-1,-306,348;0,1,-61,195;17,1,-126,279;18,1,-189,353;19,1,-280,351;0,0,-35,219;21,0,58,266;22,0,144,168",
  },
  {
    // Fire Fox, gathering fire.
    characterIds: IDS,
    actionStateIds: [0xe3, 0xe4, 0xe5, 0xe6],
    poseFrame: 30,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,0,229;0,0,-37,304;1,0,-52,309;2,0,-161,454;2,0,-15,433;1,-1,5,292;5,-1,-8,269;6,-1,-13,264;7,-1,32,290;1,1,-49,283;9,1,-81,253;10,1,-72,285;11,1,-38,325;0,-1,36,201;13,-1,84,108;14,-1,66,13;15,-1,178,1;0,1,-5,201;17,1,-25,97;18,1,-50,13;19,1,15,-4;0,0,-11,192;21,0,-116,237;22,0,-225,309",
  },
  {
    // Fire Fox, flying. The game turns him to the way he flies; this is him flying level.
    characterIds: IDS,
    actionStateIds: [0xe7, 0xe8],
    poseFrame: 30,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,0,228;0,0,69,273;1,0,82,282;2,0,263,294;2,0,165,183;1,-1,78,251;5,-1,93,210;6,-1,100,183;7,-1,58,205;1,1,33,260;9,1,-12,243;10,1,-25,177;11,1,17,154;0,-1,11,196;13,-1,-87,154;14,-1,-177,119;15,-1,-256,37;0,1,11,196;17,1,97,132;18,1,3,114;19,1,54,41;0,0,-24,197;21,0,-134,169;22,0,-264,148",
  },
  {
    // Reflector, as it comes out and hits.
    characterIds: IDS,
    actionStateIds: [0xec, 0xf1],
    frames: [1, 2],
    poseFrame: 2,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,-7,219;0,0,15,299;1,0,12,315;2,0,81,482;2,0,138,346;1,-1,44,282;5,-1,43,249;6,-1,106,226;7,-1,122,228;1,1,-13,272;9,1,-54,249;10,1,-15,198;11,1,34,204;0,-1,29,191;13,-1,95,109;14,-1,66,16;15,-1,179,4;0,1,-12,191;17,1,-38,92;18,1,-76,15;19,1,-4,0;0,0,-18,182;21,0,-129,181;22,0,-243,137",
  },
  {
    // Reflector, held up: waiting, reflecting and turning.
    characterIds: IDS,
    actionStateIds: [0xed, 0xef, 0xf0, 0xf2, 0xf4, 0xf5],
    poseFrame: 30,
    jointNames: FOX_JOINTS,
    joints:
      "-1,0,-15,170;0,0,6,250;1,0,3,266;2,0,72,433;2,0,129,297;1,-1,35,233;5,-1,82,224;6,-1,107,284;7,-1,70,311;1,1,-21,223;9,1,14,196;10,1,67,202;11,1,73,257;0,-1,21,142;13,-1,115,96;14,-1,63,14;15,-1,175,1;0,1,-20,142;17,1,-88,63;18,1,-163,13;19,1,-73,-2;0,0,-26,133;21,0,-118,200;22,0,-224,276",
  },
];
