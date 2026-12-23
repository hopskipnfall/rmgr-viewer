// Jigglypuff's attack poses, one per move (see ../attackSkeletons.ts).
import type { AttackSkeleton } from "../attackSkeletons.js";

/** Jigglypuff, then the Smash Remix versions of him whose pose and timing match. */
const IDS = [0x0a, 0x18, 0x2e, 0x2f];

const JIGGLYPUFF_JOINTS =
  "body,head_top,face_front,l_shoulder,l_hand,l_hand_tip,r_shoulder,r_hand,r_hand_tip,l_foot,l_toe,r_foot,r_toe";

export const JIGGLYPUFF_ATTACKS: readonly AttackSkeleton[] = [
  {
    // Get-up attack from face down: frames 20-25.
    characterIds: IDS,
    actionStateId: 0x4f,
    firstActiveFrame: 21,
    lastActiveFrame: 26,
    poseFrame: 22,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,-24,261;0,0,112,176;0,0,-78,237;0,-1,87,257;3,-1,140,245;4,-1,180,249;0,1,29,163;6,1,62,118;7,1,73,79;0,-1,-136,322;9,-1,-285,496;0,1,-106,175;11,1,-176,24",
  },
  {
    // Get-up attack from face up: frames 18-26.
    characterIds: IDS,
    actionStateId: 0x50,
    firstActiveFrame: 19,
    lastActiveFrame: 27,
    poseFrame: 21,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,-94,220;0,0,12,282;0,0,-174,110;0,-1,9,166;3,-1,65,168;4,-1,109,165;0,1,-115,329;6,1,-117,384;7,1,-119,421;0,-1,-74,103;9,-1,47,18;0,1,-217,256;11,1,-412,259",
  },
  {
    // Fast ledge attack (under 100%), after climbing up: frames 1-10.
    characterIds: IDS,
    actionStateId: 0x5d,
    firstActiveFrame: 1,
    lastActiveFrame: 10,
    poseFrame: 3,
    counterOffset: 1,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,-4,276;0,0,-156,329;0,0,78,410;0,-1,-103,299;3,-1,-154,320;4,-1,-190,332;0,1,-103,299;6,1,-154,320;7,1,-191,333;0,-1,47,161;9,-1,276,143;0,1,111,326;11,1,229,492",
  },
  {
    // Slow ledge attack (100% and over), after climbing up: frames 33-40.
    characterIds: IDS,
    actionStateId: 0x5f,
    firstActiveFrame: 33,
    lastActiveFrame: 40,
    poseFrame: 34,
    counterOffset: 1,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,98;0,0,52,211;0,0,152,42;0,-1,107,106;3,-1,-7,110;4,-1,-97,116;0,1,107,106;6,1,-7,110;7,1,-97,117;0,-1,-101,101;9,-1,-304,146;0,1,-97,102;11,1,-276,146",
  },
  {
    // Jab: frames 5-6.
    characterIds: IDS,
    actionStateId: 0xbe,
    firstActiveFrame: 6,
    lastActiveFrame: 7,
    poseFrame: 6,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,63,157;0,0,97,278;0,0,209,77;0,-1,171,163;3,-1,288,158;4,-1,374,154;0,1,-27,229;6,1,-73,262;7,1,-106,285;0,-1,15,69;9,-1,150,5;0,1,-63,138;11,1,-183,64",
  },
  {
    // Second jab: frames 5-7.
    characterIds: IDS,
    actionStateId: 0xbf,
    firstActiveFrame: 6,
    lastActiveFrame: 8,
    poseFrame: 7,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,98,192;0,0,129,319;0,0,151,108;0,-1,-11,230;3,-1,-66,242;4,-1,-103,243;0,1,217,177;6,1,332,168;7,1,417,159;0,-1,26,93;9,-1,140,-10;0,1,-23,194;11,1,-166,188",
  },
  {
    // Dash attack: frames 5-18.
    characterIds: IDS,
    actionStateId: 0xc0,
    firstActiveFrame: 5,
    lastActiveFrame: 18,
    poseFrame: 11,
    counterOffset: 1,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,254;0,0,158,198;0,0,-80,131;0,-1,53,210;3,-1,37,209;4,-1,11,206;0,1,45,204;6,1,89,211;7,1,43,201;0,-1,-86,324;9,-1,-150,455;0,1,-74,333;11,1,-137,458",
  },
  {
    // Forward tilt, angled up: frames 7-10.
    characterIds: IDS,
    actionStateId: 0xc1,
    firstActiveFrame: 8,
    lastActiveFrame: 11,
    poseFrame: 9,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,63,220;0,0,52,365;0,0,233,204;0,-1,92,217;3,-1,128,252;4,-1,167,283;0,1,54,251;6,1,1,265;7,1,-28,271;0,-1,184,261;9,-1,393,355;0,1,6,113;11,1,-4,0",
  },
  {
    // Forward tilt: frames 7-10.
    characterIds: IDS,
    actionStateId: 0xc3,
    firstActiveFrame: 8,
    lastActiveFrame: 11,
    poseFrame: 9,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,63,220;0,0,63,365;0,0,232,190;0,-1,113,298;3,-1,146,312;4,-1,177,321;0,1,57,334;6,1,74,365;7,1,84,386;0,-1,189,199;9,-1,418,216;0,1,7,112;11,1,4,-1",
  },
  {
    // Forward tilt, angled down: frames 7-10.
    characterIds: IDS,
    actionStateId: 0xc5,
    firstActiveFrame: 8,
    lastActiveFrame: 11,
    poseFrame: 9,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,63,220;0,0,74,365;0,0,229,177;0,-1,91,222;3,-1,128,257;4,-1,166,287;0,1,58,244;6,1,5,259;7,1,-24,264;0,-1,172,153;9,-1,392,92;0,1,6,113;11,1,-4,0",
  },
  {
    // Up tilt: frames 7-14.
    characterIds: IDS,
    actionStateId: 0xc7,
    firstActiveFrame: 8,
    lastActiveFrame: 15,
    poseFrame: 9,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,236;0,0,146,152;0,0,-99,134;0,-1,131,161;3,-1,148,131;4,-1,156,101;0,1,131,161;6,1,148,131;7,1,156,101;0,-1,-33,123;9,-1,25,-22;0,1,-31,351;11,1,38,577",
  },
  {
    // Down tilt: frames 11-15.
    characterIds: IDS,
    actionStateId: 0xc9,
    firstActiveFrame: 12,
    lastActiveFrame: 16,
    poseFrame: 14,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,124,156;0,0,122,220;0,0,312,148;0,-1,133,217;3,-1,89,264;4,-1,66,296;0,1,76,153;6,1,33,115;7,1,7,79;0,-1,226,130;9,-1,521,142;0,1,18,86;11,1,129,-2",
  },
  {
    // Forward smash: frames 12-19.
    characterIds: IDS,
    actionStateId: 0xcc,
    firstActiveFrame: 13,
    lastActiveFrame: 20,
    poseFrame: 14,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,204;0,0,-49,323;0,0,143,232;0,-1,137,270;3,-1,117,293;4,-1,110,317;0,1,-98,148;6,1,-125,164;7,1,-152,174;0,-1,25,196;9,-1,290,187;0,1,-116,161;11,1,-224,77",
  },
  {
    // Up smash: frames 8-14.
    characterIds: IDS,
    actionStateId: 0xcf,
    firstActiveFrame: 9,
    lastActiveFrame: 15,
    poseFrame: 12,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,-3,242;0,0,17,439;0,0,141,185;0,-1,67,194;3,-1,120,172;4,-1,155,138;0,1,23,183;6,1,84,160;7,1,133,135;0,-1,-56,151;9,-1,10,10;0,1,-88,165;11,1,-102,31",
  },
  {
    // Down smash: frames 7-26.
    characterIds: IDS,
    actionStateId: 0xd0,
    firstActiveFrame: 8,
    lastActiveFrame: 27,
    poseFrame: 10,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,145;0,0,0,266;0,0,61,120;0,-1,53,93;3,-1,60,76;4,-1,60,72;0,1,-48,96;6,1,-54,73;7,1,-54,67;0,-1,113,93;9,-1,385,13;0,1,-113,91;11,1,-340,8",
  },
  {
    // Neutral air: frames 6-33.
    characterIds: IDS,
    actionStateId: 0xd1,
    firstActiveFrame: 7,
    lastActiveFrame: 34,
    poseFrame: 11,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,157;0,0,66,264;0,0,132,75;0,-1,97,159;3,-1,136,179;4,-1,169,184;0,1,-80,188;6,1,-124,219;7,1,-162,237;0,-1,119,111;9,-1,369,83;0,1,-55,97;11,1,-20,125",
  },
  {
    // Forward air: frames 8-23.
    characterIds: IDS,
    actionStateId: 0xd2,
    firstActiveFrame: 9,
    lastActiveFrame: 24,
    poseFrame: 11,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,157;0,0,-161,209;0,0,110,260;0,-1,96,212;3,-1,135,236;4,-1,172,241;0,1,92,109;6,1,129,126;7,1,164,146;0,-1,121,201;9,-1,370,158;0,1,121,115;11,1,336,154",
  },
  {
    // Back air: frames 8-21.
    characterIds: IDS,
    actionStateId: 0xd3,
    firstActiveFrame: 9,
    lastActiveFrame: 22,
    poseFrame: 11,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,47,138;0,0,145,234;0,0,71,115;0,-1,66,84;3,-1,30,65;4,-1,-7,60;0,1,-80,137;6,1,-79,111;7,1,-66,97;0,-1,-18,78;9,-1,35,0;0,1,-101,123;11,1,-351,100",
  },
  {
    // Up air: frames 8-16.
    characterIds: IDS,
    actionStateId: 0xd4,
    firstActiveFrame: 9,
    lastActiveFrame: 17,
    poseFrame: 11,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,157;0,0,-37,316;0,0,50,149;0,-1,27,275;3,-1,-8,385;4,-1,-20,472;0,1,-103,135;6,1,-157,123;7,1,-196,100;0,-1,31,33;9,-1,-7,-94;0,1,-69,83;11,1,-170,5",
  },
  {
    // Down air: frames 4-32.
    characterIds: IDS,
    actionStateId: 0xd5,
    firstActiveFrame: 5,
    lastActiveFrame: 33,
    poseFrame: 17,
    jointNames: JIGGLYPUFF_JOINTS,
    joints:
      "-1,0,0,157;0,0,-110,294;0,0,29,64;0,-1,61,210;3,-1,85,248;4,-1,116,266;0,1,-79,141;6,1,-122,134;7,1,-154,113;0,-1,99,56;9,-1,241,-114;0,1,33,21;11,1,154,-134",
  },
];
