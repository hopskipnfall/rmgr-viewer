// DK's poses for the ledge, grabs, throws, being held and specials (see ../actionSkeletons.ts).
import type { ActionSkeleton } from "../actionSkeletons.js";

/** DK, then the Smash Remix versions of the same fighter. */
const IDS = [0x02, 0x10, 0x2c];

const DK_JOINTS =
  "pelvis,chest,neck,head_top,face_front,l_shoulder,l_elbow,l_hand,l_hand_tip,r_shoulder,r_elbow,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe";

export const DK_ACTIONS: readonly ActionSkeleton[] = [
  {
    // Hanging from the ledge: catching it and waiting. The hands are on the stage's corner.
    characterIds: IDS,
    actionStateIds: [0x54, 0x55],
    poseFrame: 30,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,-174,255;0,0,-217,358;1,0,-205,786;2,0,-372,888;2,0,-20,931;2,-1,-201,641;5,-1,-21,558;6,-1,-38,776;7,-1,64,862;2,1,-228,656;9,1,-48,569;10,1,-54,789;11,1,7,856;0,-1,-170,234;13,-1,-128,248;14,-1,-96,99;15,-1,65,-72;0,1,-187,243;17,1,-81,341;18,1,-121,140;19,1,49,-30",
  },
  {
    // Grab, while the grab box is out.
    characterIds: IDS,
    actionStateIds: [0xa6],
    frames: [7, 7],
    poseFrame: 7,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,-77,211;0,0,-168,273;1,0,228,436;2,0,267,629;2,0,428,309;2,-1,99,392;5,-1,233,260;6,-1,446,303;7,-1,469,399;2,1,98,386;9,1,230,311;10,1,447,285;11,1,455,364;0,-1,-64,192;13,-1,13,83;14,-1,-176,37;15,-1,56,-22;0,1,-78,197;17,1,82,220;18,1,68,24;19,1,293,2",
  },
  {
    // Holding a grabbed fighter.
    characterIds: IDS,
    actionStateIds: [0xa7, 0xa8],
    poseFrame: 3,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,-147,237;0,0,-239,299;1,0,133,512;2,0,208,694;2,0,305,349;2,-1,11,452;5,-1,79,265;6,-1,293,297;7,-1,308,406;2,1,10,446;9,1,89,330;10,1,300,306;11,1,293,389;0,-1,-135,218;13,-1,-20,157;14,-1,-169,32;15,-1,47,0;0,1,-149,223;17,1,14,202;18,1,116,33;19,1,333,-2",
  },
  {
    // Being held by another fighter, who decides where. The same whoever holds.
    characterIds: IDS,
    actionStateIds: [0xab, 0xac],
    poseFrame: 4,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,-212,250;0,0,-303,313;1,0,-11,626;2,0,-190,709;2,0,158,792;2,-1,-106,534;5,-1,-214,364;6,-1,-132,226;7,-1,-200,87;2,1,-113,525;9,1,-243,379;10,1,-144,226;11,1,-223,95;0,-1,-198,232;13,-1,-179,98;14,-1,-369,40;15,-1,-141,1;0,1,-214,236;17,1,-187,84;18,1,-380,37;19,1,-160,3",
  },
  {
    // Forward throw: lifting the fighter to carry.
    characterIds: IDS,
    actionStateIds: [0xa9],
    poseFrame: 14,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,-68,238;0,0,-175,264;1,0,-135,691;2,0,-253,848;2,0,94,757;2,-1,-156,551;5,-1,-88,397;6,-1,71,546;7,-1,142,643;2,1,-151,557;9,1,-85,400;10,1,81,541;11,1,150,653;0,-1,-50,221;13,-1,-2,98;14,-1,-189,43;15,-1,51,-4;0,1,-63,227;17,1,5,95;18,1,-184,40;19,1,58,19",
  },
  {
    // Back throw, the whole of it.
    characterIds: IDS,
    actionStateIds: [0xaa],
    poseFrame: 8,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,61,285;0,0,153,335;1,0,44,747;2,0,117,930;2,0,-185,749;2,-1,59,627;5,-1,-98,747;6,-1,2,941;7,-1,70,917;2,1,110,605;9,1,-29,719;10,1,73,913;11,1,184,880;0,-1,23,266;13,-1,-111,292;14,-1,-205,132;15,-1,-442,139;0,1,86,272;17,1,27,138;18,1,127,35;19,1,2,1",
  },
  {
    // Carrying a fighter: waiting, walking, turning, jumping and landing.
    characterIds: IDS,
    actionStateIds: [0xeb, 0xec, 0xed, 0xee, 0xef, 0xf0, 0xf1, 0xf2, 0xf3],
    poseFrame: 30,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,-246,274;0,0,-334,340;1,0,93,307;2,0,232,445;2,0,190,94;2,-1,-42,320;5,-1,132,237;6,-1,90,435;7,-1,13,505;2,1,-46,327;9,1,108,240;10,1,81,430;11,1,18,509;0,-1,-234,254;13,-1,-112,217;14,-1,-164,33;15,-1,67,-7;0,1,-248,260;17,1,-117,211;18,1,-163,28;19,1,56,-9",
  },
  {
    // Throwing the carried fighter, the whole of it.
    characterIds: IDS,
    actionStateIds: [0xf4, 0xf5],
    poseFrame: 14,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,-156,206;0,0,-257,251;1,0,-2,596;2,0,-32,790;2,0,230,545;2,-1,-90,488;5,-1,48,601;6,-1,-140,665;7,-1,-211,661;2,1,-87,488;9,1,7,596;10,1,-148,663;11,1,-193,668;0,-1,-141,188;13,-1,-25,133;14,-1,-199,41;15,-1,36,-23;0,1,-154,194;17,1,-35,280;18,1,-68,88;19,1,150,135",
  },
  {
    // Giant Punch, winding up.
    characterIds: IDS,
    actionStateIds: [0xe0, 0xe1],
    poseFrame: 2,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,-80,244;0,0,-113,342;1,0,-16,601;2,0,-4,790;2,0,96,564;2,-1,132,482;5,-1,309,375;6,-1,485,481;7,-1,565,344;2,1,-225,562;9,1,-343,586;10,1,-413,793;11,1,-563,761;0,-1,-5,235;13,-1,159,212;14,-1,249,37;15,-1,456,1;0,1,-154,219;17,1,-168,232;18,1,-161,37;19,1,16,2",
  },
  {
    // Giant Punch, not fully charged.
    characterIds: IDS,
    actionStateIds: [0xe2, 0xe3],
    frames: [10, 12],
    poseFrame: 11,
    counterOffset: 1,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,156,247;0,0,95,328;1,0,516,377;2,0,659,511;2,0,608,159;2,-1,406,377;5,-1,204,424;6,-1,248,214;7,-1,111,151;2,1,354,357;9,1,558,381;10,1,773,375;11,1,775,221;0,-1,210,231;13,-1,372,214;14,-1,267,37;15,-1,504,1;0,1,106,228;17,1,63,88;18,1,-111,107;19,1,82,-15",
  },
  {
    // Giant Punch, fully charged.
    characterIds: IDS,
    actionStateIds: [0xe4, 0xe5],
    frames: [10, 17],
    poseFrame: 12,
    counterOffset: 1,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,170,247;0,0,109,328;1,0,534,369;2,0,677,501;2,0,624,150;2,-1,413,378;5,-1,211,424;6,-1,226,207;7,-1,83,171;2,1,380,346;9,1,587,363;10,1,798,352;11,1,788,205;0,-1,224,231;13,-1,383,198;14,-1,256,35;15,-1,489,-4;0,1,120,228;17,1,64,94;18,1,-101,109;19,1,85,-8",
  },
  {
    // Spinning Kong.
    characterIds: IDS,
    actionStateIds: [0xe6, 0xe7],
    frames: [4, 73],
    poseFrame: 62,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,-87,262;0,0,-147,354;1,0,10,489;2,0,79,596;2,0,3,258;2,-1,-209,437;5,-1,-367,308;6,-1,-484,206;7,-1,-516,68;2,1,126,465;9,1,271,377;10,1,439,247;11,1,360,111;0,-1,-113,241;13,-1,13,260;14,-1,-18,76;15,-1,170,-78;0,1,-62,248;17,1,74,197;18,1,-33,30;19,1,178,-13",
  },
  {
    // Hand Slap: the script's round is 34 frames, with hitboxes on 17-18 and 27-28.
    characterIds: IDS,
    actionStateIds: [0xe9],
    frames: [17, 28],
    poseFrame: 21,
    counterOffset: 1,
    loopFrames: 34,
    jointNames: DK_JOINTS,
    joints:
      "-1,0,-205,284;0,0,-273,372;1,0,149,351;2,0,325,438;2,0,165,139;2,-1,-11,429;5,-1,147,508;6,-1,228,707;7,-1,449,710;2,1,39,297;9,1,93,97;10,1,295,59;11,1,430,-184;0,-1,-210,267;13,-1,-85,244;14,-1,-164,69;15,-1,33,27;0,1,-200,266;17,1,-68,203;18,1,-177,37;19,1,36,-30",
  },
];
