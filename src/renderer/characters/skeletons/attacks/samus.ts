// Samus's attack poses, one per move (see ../attackSkeletons.ts).
import type { AttackSkeleton } from "../attackSkeletons.js";

/** Samus, then the Smash Remix versions of her whose pose and timing match. */
const IDS = [0x03, 0x11, 0x24, 0x33];

const SAMUS_JOINTS =
  "pelvis,neck,head_top,face_front,l_shoulder,l_elbow,l_hand,l_hand_tip,r_shoulder,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe";

export const SAMUS_ATTACKS: readonly AttackSkeleton[] = [
  {
    // Get-up attack from face down: frames 20-24.
    characterIds: IDS,
    actionStateId: 0x4f,
    firstActiveFrame: 21,
    lastActiveFrame: 25,
    poseFrame: 22,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,-112,326;0,0,-49,225;1,0,-16,191;1,0,-118,228;1,-1,-50,265;4,-1,-5,152;5,-1,33,54;6,-1,45,4;1,1,-52,264;8,1,7,157;9,1,83,3;0,-1,-176,369;11,-1,-48,274;12,-1,-215,207;13,-1,-205,101;0,1,-177,368;15,1,-327,427;16,1,-503,499;17,1,-505,432",
  },
  {
    // Get-up attack from face up: frames 18-19.
    characterIds: IDS,
    actionStateId: 0x50,
    firstActiveFrame: 19,
    lastActiveFrame: 20,
    poseFrame: 20,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,-12,153;0,0,-17,38;1,0,-19,-10;1,0,-33,94;1,-1,-92,63;4,-1,-97,149;5,-1,-100,55;6,-1,-93,0;1,1,80,66;8,1,68,178;9,1,138,24;0,-1,6,228;11,-1,166,218;12,-1,356,216;13,-1,438,286;0,1,6,230;15,1,-155,235;16,1,-345,243;17,1,-404,209",
  },
  {
    // Fast ledge attack (under 100%), after climbing up: frames 6-11.
    characterIds: IDS,
    actionStateId: 0x5d,
    firstActiveFrame: 6,
    lastActiveFrame: 11,
    poseFrame: 7,
    counterOffset: 1,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,29,148;0,0,-27,151;1,0,-52,156;1,0,34,126;1,-1,-69,75;4,-1,-76,-12;5,-1,-111,-92;6,-1,-101,-141;1,1,7,243;8,1,100,172;9,1,112,163;0,-1,54,106;11,-1,17,79;12,-1,171,-10;13,-1,200,-74;0,1,69,171;15,1,213,182;16,1,383,193;17,1,452,161",
  },
  {
    // Slow ledge attack (100% and over), after climbing up: frames 14-18.
    characterIds: IDS,
    actionStateId: 0x5f,
    firstActiveFrame: 14,
    lastActiveFrame: 18,
    poseFrame: 16,
    counterOffset: 1,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,20,264;0,0,78,380;1,0,99,423;1,0,99,316;1,-1,129,310;4,-1,244,308;5,-1,344,307;6,-1,397,281;1,1,-20,400;8,1,-141,400;9,1,-86,286;0,-1,-11,190;11,-1,25,34;12,-1,-162,61;13,-1,-222,-25;0,1,-44,215;15,1,115,196;16,1,43,23;17,1,113,10",
  },
  {
    // Jab: frames 4-5.
    characterIds: IDS,
    actionStateId: 0xbe,
    firstActiveFrame: 5,
    lastActiveFrame: 6,
    poseFrame: 5,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,195,332;0,0,253,377;1,0,272,408;1,0,236,310;1,-1,325,355;4,-1,447,346;5,-1,553,338;6,-1,597,310;1,1,154,398;8,1,62,326;9,1,140,174;0,-1,202,256;11,-1,355,211;12,-1,311,27;13,-1,418,10;0,1,162,256;15,1,85,131;16,1,-96,74;17,1,-54,16",
  },
  {
    // Second jab: frames 7-11.
    characterIds: IDS,
    actionStateId: 0xbf,
    firstActiveFrame: 8,
    lastActiveFrame: 12,
    poseFrame: 11,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,232,269;0,0,333,336;1,0,361,373;1,0,326,270;1,-1,240,353;4,-1,122,383;5,-1,54,358;6,-1,4,333;1,1,371,302;8,1,452,211;9,1,623,199;0,-1,249,193;11,-1,399,242;12,-1,332,64;13,-1,426,10;0,1,195,193;15,1,120,70;16,1,-68,94;17,1,-22,36",
  },
  {
    // Dash attack: frames 7-26.
    characterIds: IDS,
    actionStateId: 0xc0,
    firstActiveFrame: 7,
    lastActiveFrame: 26,
    poseFrame: 11,
    counterOffset: 1,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,0,290;0,0,104,339;1,0,146,362;1,0,73,286;1,-1,34,400;4,-1,-36,449;5,-1,-125,421;6,-1,-176,391;1,1,108,282;8,1,76,175;9,1,76,298;0,-1,-71,258;11,-1,78,201;12,-1,-112,197;13,-1,-67,110;0,1,-71,258;15,1,-222,204;16,1,-401,141;17,1,-428,79",
  },
  {
    // Forward tilt, angled up: frames 7-11.
    characterIds: IDS,
    actionStateId: 0xc1,
    firstActiveFrame: 8,
    lastActiveFrame: 12,
    poseFrame: 9,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,31,400;0,0,-57,459;1,0,-95,477;1,0,11,464;1,-1,-49,362;4,-1,-5,285;5,-1,29,337;6,-1,71,374;1,1,-47,511;8,1,40,526;9,1,99,586;0,-1,96,352;11,-1,95,198;12,-1,61,25;13,-1,85,3;0,1,111,417;15,1,262,467;16,1,441,525;17,1,480,503",
  },
  {
    // Forward tilt, angled a little up: frames 7-11.
    characterIds: IDS,
    actionStateId: 0xc2,
    firstActiveFrame: 8,
    lastActiveFrame: 12,
    poseFrame: 9,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,21,400;0,0,-59,479;1,0,-96,506;1,0,7,471;1,-1,-74,385;4,-1,-40,295;5,-1,-3,348;6,-1,43,379;1,1,-32,517;8,1,62,511;9,1,118,581;0,-1,77,342;11,-1,81,196;12,-1,65,24;13,-1,78,1;0,1,103,402;15,1,261,424;16,1,449,448;17,1,480,414",
  },
  {
    // Forward tilt: frames 7-11.
    characterIds: IDS,
    actionStateId: 0xc3,
    firstActiveFrame: 8,
    lastActiveFrame: 12,
    poseFrame: 9,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,23,400;0,0,-41,491;1,0,-72,524;1,0,23,470;1,-1,-74,401;4,-1,-52,305;5,-1,-9,351;6,-1,41,374;1,1,-7,527;8,1,85,502;9,1,151,555;0,-1,67,334;11,-1,60,191;12,-1,67,25;13,-1,57,-4;0,1,104,388;15,1,263,376;16,1,452,361;17,1,473,317",
  },
  {
    // Forward tilt, angled a little down: frames 7-11.
    characterIds: IDS,
    actionStateId: 0xc4,
    firstActiveFrame: 8,
    lastActiveFrame: 12,
    poseFrame: 9,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,35,400;0,0,-23,508;1,0,-52,545;1,0,42,492;1,-1,-54,432;4,-1,-41,321;5,-1,8,387;6,-1,60,415;1,1,8,516;8,1,96,467;9,1,170,552;0,-1,65,327;11,-1,42,190;12,-1,68,30;13,-1,31,-1;0,1,112,373;15,1,267,332;16,1,449,283;17,1,464,235",
  },
  {
    // Forward tilt, angled down: frames 7-11.
    characterIds: IDS,
    actionStateId: 0xc5,
    firstActiveFrame: 8,
    lastActiveFrame: 12,
    poseFrame: 9,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,62,400;0,0,28,517;1,0,6,559;1,0,87,487;1,-1,-19,447;4,-1,-29,335;5,-1,37,382;6,-1,94,394;1,1,60,521;8,1,137,458;9,1,227,530;0,-1,77,324;11,-1,34,189;12,-1,66,29;13,-1,28,1;0,1,132,358;15,1,270,279;16,1,432,184;17,1,438,135",
  },
  {
    // Up tilt: frames 8-29.
    characterIds: IDS,
    actionStateId: 0xc7,
    firstActiveFrame: 9,
    lastActiveFrame: 30,
    poseFrame: 21,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,-3,391;0,0,-93,314;1,0,-128,282;1,0,-89,379;1,-1,-44,285;4,-1,-23,369;5,-1,17,444;6,-1,52,456;1,1,-65,349;8,1,4,448;9,1,-162,503;0,-1,80,394;11,-1,72,235;12,-1,60,46;13,-1,44,2;0,1,52,453;15,1,17,611;16,1,-24,797;17,1,-88,806",
  },
  {
    // Down tilt: frames 8-12.
    characterIds: IDS,
    actionStateId: 0xc9,
    firstActiveFrame: 9,
    lastActiveFrame: 13,
    poseFrame: 10,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,159,139;0,0,92,247;1,0,71,286;1,0,135,198;1,-1,30,173;4,-1,-59,155;5,-1,-37,53;6,-1,-45,-4;1,1,179,286;8,1,233,329;9,1,389,363;0,-1,190,62;11,-1,170,45;12,-1,59,38;13,-1,-21,-9;0,1,226,111;15,1,381,79;16,1,565,40;17,1,594,-13",
  },
  {
    // Forward smash, angled up: frames 12-15.
    characterIds: IDS,
    actionStateId: 0xca,
    firstActiveFrame: 13,
    lastActiveFrame: 16,
    poseFrame: 14,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,194,324;0,0,242,426;1,0,257,471;1,0,266,363;1,-1,141,430;4,-1,76,376;5,-1,160,314;6,-1,180,267;1,1,307,383;8,1,413,443;9,1,566,526;0,-1,177,247;11,-1,330,208;12,-1,304,19;13,-1,283,44;0,1,177,247;15,1,35,173;16,1,-134,86;17,1,-106,105",
  },
  {
    // Forward smash, angled a little up: frames 12-15.
    characterIds: IDS,
    actionStateId: 0xcb,
    firstActiveFrame: 13,
    lastActiveFrame: 16,
    poseFrame: 14,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,194,294;0,0,242,397;1,0,257,442;1,0,266,333;1,-1,141,401;4,-1,56,360;5,-1,134,287;6,-1,151,238;1,1,307,353;8,1,425,385;9,1,595,424;0,-1,177,218;11,-1,335,215;12,-1,320,25;13,-1,296,48;0,1,177,218;15,1,30,155;16,1,-145,81;17,1,-118,101",
  },
  {
    // Forward smash: frames 12-15.
    characterIds: IDS,
    actionStateId: 0xcc,
    firstActiveFrame: 13,
    lastActiveFrame: 16,
    poseFrame: 14,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,194,254;0,0,242,357;1,0,257,402;1,0,266,294;1,-1,141,361;4,-1,23,371;5,-1,78,282;6,-1,93,241;1,1,307,313;8,1,429,316;9,1,604,314;0,-1,177,178;11,-1,334,207;12,-1,312,18;13,-1,290,41;0,1,177,178;15,1,34,110;16,1,-155,80;17,1,-129,102",
  },
  {
    // Forward smash, angled a little down: frames 12-15.
    characterIds: IDS,
    actionStateId: 0xcd,
    firstActiveFrame: 13,
    lastActiveFrame: 16,
    poseFrame: 14,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,194,254;0,0,261,344;1,0,282,386;1,0,277,278;1,-1,161,360;4,-1,50,374;5,-1,110,288;6,-1,122,244;1,1,317,290;8,1,435,261;9,1,604,214;0,-1,177,178;11,-1,334,207;12,-1,312,18;13,-1,290,41;0,1,177,178;15,1,34,110;16,1,-155,80;17,1,-129,102",
  },
  {
    // Forward smash, angled down: frames 12-15.
    characterIds: IDS,
    actionStateId: 0xce,
    firstActiveFrame: 13,
    lastActiveFrame: 16,
    poseFrame: 14,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,194,254;0,0,274,336;1,0,301,376;1,0,282,270;1,-1,178,366;4,-1,71,386;5,-1,129,298;6,-1,137,254;1,1,320,273;8,1,424,212;9,1,574,119;0,-1,177,178;11,-1,334,207;12,-1,312,18;13,-1,290,41;0,1,177,178;15,1,34,110;16,1,-155,80;17,1,-129,102",
  },
  {
    // Up smash: frames 17-34.
    characterIds: IDS,
    actionStateId: 0xcf,
    firstActiveFrame: 18,
    lastActiveFrame: 35,
    poseFrame: 22,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,-14,326;0,0,-48,442;1,0,-62,488;1,0,9,407;1,-1,-92,399;4,-1,-103,324;5,-1,-16,364;6,-1,28,353;1,1,-36,414;8,1,20,523;9,1,104,674;0,-1,-30,249;11,-1,117,191;12,-1,59,25;13,-1,165,3;0,1,-31,249;15,1,39,123;16,1,-122,29;17,1,-56,9",
  },
  {
    // Down smash: frames 8-22.
    characterIds: IDS,
    actionStateId: 0xd0,
    firstActiveFrame: 9,
    lastActiveFrame: 23,
    poseFrame: 11,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,7,182;0,0,-106,261;1,0,-145,289;1,0,-47,255;1,-1,-140,167;4,-1,-89,68;5,-1,-48,32;6,-1,-90,1;1,1,-30,315;8,1,52,376;9,1,-23,273;0,-1,31,116;11,-1,119,103;12,-1,0,28;13,-1,20,-3;0,1,63,172;15,1,209,123;16,1,381,71;17,1,442,36",
  },
  {
    // Neutral air: frames 4-27.
    characterIds: IDS,
    actionStateId: 0xd1,
    firstActiveFrame: 5,
    lastActiveFrame: 28,
    poseFrame: 9,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,0,318;0,0,56,429;1,0,65,473;1,0,92,373;1,-1,-41,426;4,-1,-146,366;5,-1,-236,314;6,-1,-272,294;1,1,108,394;8,1,111,309;9,1,149,200;0,-1,-17,242;11,-1,-61,233;12,-1,44,176;13,-1,105,99;0,1,-17,242;15,1,124,318;16,1,292,407;17,1,253,462",
  },
  {
    // Forward air: frames 5-27.
    characterIds: IDS,
    actionStateId: 0xd2,
    firstActiveFrame: 6,
    lastActiveFrame: 28,
    poseFrame: 14,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,-2,327;0,0,40,425;1,0,50,469;1,0,74,367;1,-1,-61,425;4,-1,-156,356;5,-1,-59,314;6,-1,-24,269;1,1,104,385;8,1,225,380;9,1,400,372;0,-1,-16,251;11,-1,136,205;12,-1,-33,121;13,-1,-5,16;0,1,-16,251;15,1,-2,91;16,1,-177,15;17,1,-172,-58",
  },
  {
    // Back air: frames 5-16.
    characterIds: IDS,
    actionStateId: 0xd3,
    firstActiveFrame: 6,
    lastActiveFrame: 17,
    poseFrame: 8,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,0,246;0,0,107,305;1,0,145,334;1,0,78,255;1,-1,113,264;4,-1,129,155;5,-1,143,60;6,-1,126,3;1,1,31,340;8,1,-23,354;9,1,30,220;0,-1,-18,165;11,-1,133,130;12,-1,160,23;13,-1,267,11;0,1,-71,201;15,1,-209,253;16,1,-382,249;17,1,-404,272",
  },
  {
    // Up air: frames 6-19.
    characterIds: IDS,
    actionStateId: 0xd4,
    firstActiveFrame: 7,
    lastActiveFrame: 20,
    poseFrame: 10,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,-46,209;0,0,-97,99;1,0,-122,58;1,0,-48,126;1,-1,-166,174;4,-1,-109,231;5,-1,-21,185;6,-1,37,181;1,1,-11,85;8,1,50,93;9,1,-96,136;0,-1,-27,286;11,-1,55,425;12,-1,150,590;13,-1,174,678;0,1,24,257;15,1,96,358;16,1,152,469;17,1,157,538",
  },
  {
    // Down air: frames 4-12.
    characterIds: IDS,
    actionStateId: 0xd5,
    firstActiveFrame: 5,
    lastActiveFrame: 13,
    poseFrame: 8,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,0,228;0,0,-76,160;1,0,-108,130;1,0,-45,168;1,-1,-94,248;4,-1,-52,350;5,-1,-74,386;6,-1,-50,403;1,1,8,114;8,1,-2,-8;9,1,4,-179;0,-1,5,298;11,-1,1,322;12,-1,73,429;13,-1,113,513;0,1,61,262;15,1,100,280;16,1,198,441;17,1,196,472",
  },
];
