// Captain Falcon's poses for the ledge, grabs, throws, being held and specials (see ../actionSkeletons.ts).
import type { ActionSkeleton } from "../actionSkeletons.js";

/** Captain Falcon, then the Smash Remix versions of the same fighter. */
const IDS = [0x07, 0x28];

const FALCON_JOINTS =
  "pelvis,neck,head,head_top,face_front,l_shoulder,l_elbow,l_hand,l_hand_tip,r_shoulder,r_elbow,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe";

export const FALCON_ACTIONS: readonly ActionSkeleton[] = [
  {
    // Hanging from the ledge: catching it and waiting. The hands are on the stage's corner.
    characterIds: IDS,
    actionStateIds: [0x54, 0x55],
    poseFrame: 30,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,2,397;0,0,-23,478;1,0,-38,503;2,0,-77,566;2,0,-20,540;1,-1,26,536;5,-1,49,661;6,-1,69,770;7,-1,123,780;1,1,-68,418;9,1,-98,294;10,1,-1,322;11,1,47,367;0,-1,3,360;13,-1,0,203;14,-1,-115,49;15,-1,-75,-52;0,1,-29,320;17,1,18,159;18,1,-45,-28;19,1,-5,-89",
  },
  {
    // Grab, while the grab box is out.
    characterIds: IDS,
    actionStateIds: [0xa6],
    frames: [7, 7],
    poseFrame: 7,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,52,389;0,0,117,460;1,0,144,475;2,0,184,542;2,0,202,481;1,-1,169,415;5,-1,177,288;6,-1,285,292;7,-1,316,236;1,1,66,501;9,1,-56,480;10,1,35,417;11,1,69,471;0,-1,30,314;13,-1,152,200;14,-1,120,20;15,-1,228,-14;0,1,9,314;17,1,52,161;18,1,-114,61;19,1,-52,14",
  },
  {
    // Holding a grabbed fighter.
    characterIds: IDS,
    actionStateIds: [0xa7, 0xa8],
    poseFrame: 3,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,-30,409;0,0,25,490;1,0,52,505;2,0,92,573;2,0,111,512;1,-1,77,445;5,-1,65,320;6,-1,164,364;7,-1,212,318;1,1,-26,532;9,1,-73,441;10,1,25,467;11,1,7,531;0,-1,-52,334;13,-1,67,215;14,-1,145,46;15,-1,256,20;0,1,-73,334;17,1,-8,190;18,1,-143,50;19,1,-71,22",
  },
  {
    // Being held by another fighter, who decides where. The same whoever holds.
    characterIds: IDS,
    actionStateIds: [0xab, 0xac],
    poseFrame: 4,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,2,302;0,0,17,386;1,0,28,415;2,0,39,493;2,0,80,443;1,-1,18,375;5,-1,-8,251;6,-1,88,214;7,-1,136,256;1,1,20,394;9,1,-105,405;10,1,-202,353;11,1,-224,295;0,-1,-69,253;13,-1,95,231;14,-1,69,33;15,-1,176,3;0,1,-54,253;17,1,27,113;18,1,-166,60;19,1,-108,16",
  },
  {
    // Forward throw, the whole of it.
    characterIds: IDS,
    actionStateIds: [0xa9],
    poseFrame: 23,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,190,368;0,0,286,368;1,0,314,358;2,0,393,361;2,0,351,320;1,-1,273,407;5,-1,190,465;6,-1,165,374;7,-1,164,341;1,1,299,324;9,1,285,223;10,1,315,211;11,1,368,249;0,-1,110,344;13,-1,204,213;14,-1,136,26;15,-1,248,4;0,1,114,345;17,1,-49,370;18,1,-45,567;19,1,-103,617",
  },
  {
    // Back throw, for the whole action.
    characterIds: IDS,
    actionStateIds: [0xaa],
    poseFrame: 16,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,111,467;0,0,204,390;1,0,229,375;2,0,303,358;2,0,266,342;1,-1,240,472;5,-1,146,557;6,-1,63,630;7,-1,35,679;1,1,165,308;9,1,169,219;10,1,226,263;11,1,260,320;0,-1,58,397;13,-1,99,233;14,-1,145,38;15,-1,251,-4;0,1,24,451;17,1,-119,541;18,1,-289,646;19,1,-327,624",
  },
  {
    // Falcon Punch.
    characterIds: IDS,
    actionStateIds: [0xe4, 0xe5],
    frames: [43, 47],
    poseFrame: 45,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,256,265;0,0,318,316;1,0,344,329;2,0,408,361;2,0,388,299;1,-1,240,344;5,-1,115,369;6,-1,97,259;7,-1,137,229;1,1,395,284;9,1,522,264;10,1,632,247;11,1,680,207;0,-1,182,217;13,-1,341,159;14,-1,201,25;15,-1,311,-6;0,1,235,191;17,1,98,92;18,1,-69,56;19,1,-17,22",
  },
  {
    // Falcon Kick, from the ground or the air.
    characterIds: IDS,
    actionStateIds: [0xe6, 0xe9],
    frames: [13, 32],
    poseFrame: 22,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,-64,268;0,0,-32,356;1,0,-21,384;2,0,3,455;2,0,26,395;1,-1,66,327;5,-1,150,275;6,-1,176,268;7,-1,149,314;1,1,-130,383;9,1,-135,309;10,1,-198,285;11,1,-220,284;0,-1,-23,195;13,-1,145,202;14,-1,344,213;15,-1,454,221;0,1,-86,182;17,1,-241,150;18,1,-41,152;19,1,-32,198",
  },
  {
    // Falcon Kick landing from the air: one frame with a hitbox.
    characterIds: IDS,
    actionStateIds: [0xe8],
    frames: [1, 1],
    poseFrame: 1,
    counterOffset: 1,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,0,225;0,0,1,313;1,0,9,338;2,0,29,401;2,0,51,341;1,-1,73,333;5,-1,76,311;6,-1,163,304;7,-1,182,289;1,1,-68,291;9,1,-195,283;10,1,-257,224;11,1,-256,173;0,-1,6,146;13,-1,149,214;14,-1,57,47;15,-1,170,26;0,1,-35,146;17,1,20,178;18,1,-74,46;19,1,-47,23",
  },
  {
    // Falcon Dive, while it can grab.
    characterIds: IDS,
    actionStateIds: [0xeb, 0xee],
    frames: [14, 45],
    poseFrame: 30,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,92,410;0,0,134,496;1,0,162,509;2,0,233,543;2,0,214,481;1,-1,111,518;5,-1,200,430;6,-1,291,493;7,-1,302,559;1,1,160,471;9,1,268,403;10,1,322,478;11,1,342,542;0,-1,15,372;13,-1,-87,238;14,-1,-211,81;15,-1,-258,-21;0,1,40,349;17,1,163,245;18,1,-37,243;19,1,-14,167",
  },
  {
    // Falcon Dive, holding the catch.
    characterIds: IDS,
    actionStateIds: [0xec],
    poseFrame: 9,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,9,232;0,0,79,302;1,0,110,309;2,0,186,326;2,0,154,270;1,-1,79,300;5,-1,91,201;6,-1,190,193;7,-1,223,202;1,1,79,300;9,1,101,185;10,1,201,176;11,1,231,204;0,-1,-62,192;13,-1,42,194;14,-1,2,32;15,-1,98,30;0,1,-62,192;17,1,66,177;18,1,0,23;19,1,62,23",
  },
  {
    // Falcon Dive, leaping off the catch.
    characterIds: IDS,
    actionStateIds: [0xed],
    poseFrame: 31,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,-70,293;0,0,-143,254;1,0,-166,242;2,0,-224,211;2,0,-222,262;1,-1,-116,318;5,-1,-12,264;6,-1,-7,368;7,-1,-71,388;1,1,-169,194;9,1,-94,90;10,1,-127,104;11,1,-190,121;0,-1,10,274;13,-1,178,266;14,-1,286,97;15,-1,359,28;0,1,9,272;17,1,31,394;18,1,145,265;19,1,212,241",
  },
];
