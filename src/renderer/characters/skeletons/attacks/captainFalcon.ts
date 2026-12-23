// Captain Falcon's attack poses, one per move (see ../attackSkeletons.ts).
import type { AttackSkeleton } from "../attackSkeletons.js";

/** Captain Falcon, then the Smash Remix versions of him whose pose and timing match. */
const IDS = [0x07, 0x28];

const FALCON_JOINTS =
  "pelvis,neck,head,head_top,face_front,l_shoulder,l_elbow,l_hand,l_hand_tip,r_shoulder,r_elbow,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe";

export const FALCON_ATTACKS: readonly AttackSkeleton[] = [
  {
    // Get-up attack from face down: frames 20-24.
    characterIds: IDS,
    actionStateId: 0x4f,
    firstActiveFrame: 21,
    lastActiveFrame: 25,
    poseFrame: 22,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,-124,326;0,0,-58,263;1,0,-32,246;2,0,36,205;2,0,-27,187;1,-1,-56,270;5,-1,11,161;6,-1,69,66;7,-1,114,28;1,1,-65,253;9,1,-3,141;10,1,52,44;11,1,113,24;0,-1,-191,374;13,-1,-56,275;14,-1,-229,216;15,-1,-221,107;0,1,-194,368;17,1,-351,428;18,1,-537,503;19,1,-546,434",
  },
  {
    // Get-up attack from face up: frames 18-19.
    characterIds: IDS,
    actionStateId: 0x50,
    firstActiveFrame: 19,
    lastActiveFrame: 20,
    poseFrame: 20,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,-13,165;0,0,-7,71;1,0,-9,40;2,0,-41,9;2,0,-32,70;1,-1,-100,71;5,-1,-100,153;6,-1,-105,52;7,-1,-74,0;1,1,86,72;9,1,75,182;10,1,87,71;11,1,127,36;0,-1,8,245;13,-1,176,233;14,-1,375,230;15,-1,464,302;0,1,3,245;17,1,-165,254;18,1,-365,267;19,1,-427,231",
  },
  {
    // Fast ledge attack (under 100%), after climbing up: frames 5-8.
    characterIds: IDS,
    actionStateId: 0x5d,
    firstActiveFrame: 5,
    lastActiveFrame: 8,
    poseFrame: 6,
    counterOffset: 1,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,64,161;0,0,-9,244;1,0,-13,275;2,0,-23,354;2,0,24,316;1,-1,-52,169;5,-1,64,119;6,-1,106,219;7,-1,92,258;1,1,37,319;9,1,-14,270;10,1,79,215;11,1,124,210;0,-1,73,110;13,-1,73,1;14,-1,41,29;15,-1,77,-12;0,1,123,158;17,1,292,149;18,1,491,138;19,1,486,105",
  },
  {
    // Slow ledge attack (100% and over), after climbing up: frames 10-15.
    characterIds: IDS,
    actionStateId: 0x5f,
    firstActiveFrame: 10,
    lastActiveFrame: 15,
    poseFrame: 12,
    counterOffset: 1,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,27,309;0,0,57,406;1,0,71,434;2,0,106,504;2,0,127,448;1,-1,141,360;5,-1,268,341;6,-1,359,370;7,-1,357,433;1,1,-27,451;9,1,-155,449;10,1,-105,360;11,1,-49,351;0,-1,-1,228;13,-1,83,83;14,-1,-117,94;15,-1,-190,8;0,1,-36,255;17,1,121,202;18,1,11,35;19,1,88,21",
  },
  {
    // Jab: frames 5-8.
    characterIds: IDS,
    actionStateId: 0xbe,
    firstActiveFrame: 6,
    lastActiveFrame: 9,
    poseFrame: 7,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,52,342;0,0,98,420;1,0,114,441;2,0,152,497;2,0,166,435;1,-1,179,408;5,-1,293,383;6,-1,376,370;7,-1,403,363;1,1,18,427;9,1,-105,437;10,1,-19,374;11,1,42,389;0,-1,60,262;13,-1,215,200;14,-1,123,35;15,-1,232,-1;0,1,17,262;17,1,74,129;18,1,-106,56;19,1,-44,14",
  },
  {
    // Second jab: frames 4-7.
    characterIds: IDS,
    actionStateId: 0xbf,
    firstActiveFrame: 5,
    lastActiveFrame: 8,
    poseFrame: 6,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,71,353;0,0,101,440;1,0,106,470;2,0,119,544;2,0,144,488;1,-1,2,464;5,-1,-42,371;6,-1,20,399;7,-1,49,458;1,1,198,414;9,1,325,397;10,1,436,382;11,1,493,382;0,-1,32,273;13,-1,102,208;14,-1,131,26;15,-1,243,5;0,1,92,273;17,1,90,107;18,1,-106,81;19,1,-71,10",
  },
  {
    // Dash attack: frames 7-26.
    characterIds: IDS,
    actionStateId: 0xc0,
    firstActiveFrame: 7,
    lastActiveFrame: 26,
    poseFrame: 11,
    counterOffset: 1,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,-19,305;0,0,55,359;1,0,83,374;2,0,152,410;2,0,126,360;1,-1,13,423;5,-1,-61,478;6,-1,-152,446;7,-1,-138,455;1,1,97,292;9,1,63,184;10,1,43,273;11,1,75,331;0,-1,-94,271;13,-1,46,182;14,-1,-154,200;15,-1,-122,101;0,1,-94,271;17,1,-260,243;18,1,-458,213;19,1,-497,152",
  },
  {
    // Forward tilt, angled up: frames 9-15.
    characterIds: IDS,
    actionStateId: 0xc1,
    firstActiveFrame: 10,
    lastActiveFrame: 16,
    poseFrame: 12,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,47,434;0,0,-50,444;1,0,-75,460;2,0,-111,530;2,0,-49,513;1,-1,-45,508;5,-1,-107,398;6,-1,-161,302;7,-1,-145,244;1,1,-51,383;9,1,74,355;10,1,26,454;11,1,-28,470;0,-1,98,372;13,-1,240,460;14,-1,407,566;15,-1,493,586;0,1,44,346;17,1,-20,191;18,1,-124,28;19,1,-88,13",
  },
  {
    // Forward tilt, angled a little up: frames 9-15.
    characterIds: IDS,
    actionStateId: 0xc2,
    firstActiveFrame: 10,
    lastActiveFrame: 16,
    poseFrame: 12,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,48,434;0,0,-49,453;1,0,-73,471;2,0,-104,544;2,0,-43,522;1,-1,-38,512;5,-1,-109,406;6,-1,-169,314;7,-1,-158,253;1,1,-56,396;9,1,66,358;10,1,26,462;11,1,-26,480;0,-1,93,366;13,-1,252,421;14,-1,439,488;15,-1,499,483;0,1,37,346;17,1,-22,190;18,1,-123,28;19,1,-87,9",
  },
  {
    // Forward tilt: frames 9-15.
    characterIds: IDS,
    actionStateId: 0xc3,
    firstActiveFrame: 10,
    lastActiveFrame: 16,
    poseFrame: 12,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,47,434;0,0,-47,463;1,0,-70,484;2,0,-93,559;2,0,-35,532;1,-1,-30,516;5,-1,-110,417;6,-1,-178,330;7,-1,-172,267;1,1,-61,412;9,1,57,363;10,1,27,470;11,1,-23,490;0,-1,87,361;13,-1,254,377;14,-1,452,400;15,-1,491,390;0,1,29,348;17,1,-28,191;18,1,-122,27;19,1,-86,2",
  },
  {
    // Forward tilt, angled a little down: frames 9-15.
    characterIds: IDS,
    actionStateId: 0xc4,
    firstActiveFrame: 10,
    lastActiveFrame: 16,
    poseFrame: 12,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,48,434;0,0,-46,469;1,0,-67,491;2,0,-87,567;2,0,-30,537;1,-1,-25,518;5,-1,-109,422;6,-1,-183,339;7,-1,-179,275;1,1,-63,421;9,1,53,366;10,1,28,474;11,1,-21,496;0,-1,84,358;13,-1,248,325;14,-1,443,289;15,-1,492,266;0,1,25,349;17,1,-31,192;18,1,-120,27;19,1,-86,2",
  },
  {
    // Forward tilt, angled down: frames 9-15.
    characterIds: IDS,
    actionStateId: 0xc5,
    firstActiveFrame: 10,
    lastActiveFrame: 16,
    poseFrame: 12,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,47,434;0,0,-45,471;1,0,-66,494;2,0,-83,571;2,0,-27,539;1,-1,-22,519;5,-1,-109,425;6,-1,-185,344;7,-1,-183,280;1,1,-64,425;9,1,50,368;10,1,28,477;11,1,-19,499;0,-1,82,356;13,-1,228,278;14,-1,402,186;15,-1,435,176;0,1,22,350;17,1,-33,192;18,1,-120,27;19,1,-85,3",
  },
  {
    // Up tilt: frames 8-23.
    characterIds: IDS,
    actionStateId: 0xc7,
    firstActiveFrame: 9,
    lastActiveFrame: 24,
    poseFrame: 19,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,50,412;0,0,-22,353;1,0,-49,338;2,0,-112,320;2,0,-60,357;1,-1,31,274;5,-1,126,344;6,-1,111,447;7,-1,52,448;1,1,-76,435;9,1,0,481;10,1,10,539;11,1,-31,564;0,-1,137,420;13,-1,115,253;14,-1,87,57;15,-1,35,0;0,1,105,481;17,1,88,649;18,1,72,849;19,1,46,850",
  },
  {
    // Down tilt: frames 8-15.
    characterIds: IDS,
    actionStateId: 0xc9,
    firstActiveFrame: 9,
    lastActiveFrame: 16,
    poseFrame: 12,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,39,156;0,0,50,246;1,0,48,274;2,0,49,344;2,0,77,288;1,-1,144,229;5,-1,174,133;6,-1,78,173;7,-1,75,231;1,1,-46,260;9,1,-50,319;10,1,-112,241;11,1,-128,176;0,-1,98,93;13,-1,263,61;14,-1,460,24;15,-1,459,1;0,1,44,69;17,1,-31,22;18,1,-40,82;19,1,-26,3",
  },
  {
    // Forward smash, angled up: frames 16-23.
    characterIds: IDS,
    actionStateId: 0xca,
    firstActiveFrame: 17,
    lastActiveFrame: 24,
    poseFrame: 20,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,49,442;0,0,-6,532;1,0,-17,557;2,0,-30,627;2,0,25,594;1,-1,-74,467;5,-1,-118,461;6,-1,-11,485;7,-1,1,471;1,1,65,595;9,1,119,620;10,1,167,642;11,1,232,660;0,-1,83,366;13,-1,-17,232;14,-1,-137,75;15,-1,-195,4;0,1,130,418;17,1,292,463;18,1,485,515;19,1,541,482",
  },
  {
    // Forward smash: frames 16-23.
    characterIds: IDS,
    actionStateId: 0xcc,
    firstActiveFrame: 17,
    lastActiveFrame: 24,
    poseFrame: 20,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,49,442;0,0,16,543;1,0,12,570;2,0,16,642;2,0,61,598;1,-1,-63,496;5,-1,-119,518;6,-1,-9,508;7,-1,2,483;1,1,98,588;9,1,142,617;10,1,181,642;11,1,246,657;0,-1,64,360;13,-1,-33,224;14,-1,-149,63;15,-1,-203,-2;0,1,121,400;17,1,290,405;18,1,490,408;19,1,540,379",
  },
  {
    // Forward smash, angled down: frames 16-20.
    characterIds: IDS,
    actionStateId: 0xce,
    firstActiveFrame: 17,
    lastActiveFrame: 21,
    poseFrame: 20,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,49,442;0,0,32,546;1,0,32,574;2,0,48,644;2,0,85,594;1,-1,-52,512;5,-1,-121,526;6,-1,-11,511;7,-1,1,493;1,1,119,578;9,1,154,613;10,1,185,642;11,1,250,658;0,-1,51,358;13,-1,-42,220;14,-1,-155,56;15,-1,-211,-5;0,1,113,390;17,1,276,346;18,1,469,292;19,1,507,234",
  },
  {
    // Up smash: frames 4-11.
    characterIds: IDS,
    actionStateId: 0xcf,
    firstActiveFrame: 5,
    lastActiveFrame: 12,
    poseFrame: 8,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,32,519;0,0,-12,600;1,0,-28,627;2,0,-63,689;2,0,-36,679;1,-1,-87,546;5,-1,-97,450;6,-1,-124,506;7,-1,-129,568;1,1,62,652;9,1,66,777;10,1,7,682;11,1,11,636;0,-1,33,431;13,-1,16,263;14,-1,-1,66;15,-1,-21,-6;0,1,85,463;17,1,65,421;18,1,126,327;19,1,92,255",
  },
  {
    // Down smash: frames 8-22.
    characterIds: IDS,
    actionStateId: 0xd0,
    firstActiveFrame: 9,
    lastActiveFrame: 23,
    poseFrame: 11,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,10,171;0,0,-83,238;1,0,-105,260;2,0,-160,315;2,0,-105,300;1,-1,-149,158;5,-1,-103,46;6,-1,-55,81;7,-1,-63,143;1,1,-17,317;9,1,97,298;10,1,107,307;11,1,82,345;0,-1,32,100;13,-1,128,84;14,-1,-12,25;15,-1,11,0;0,1,68,157;17,1,219,105;18,1,396,40;19,1,448,-18",
  },
  {
    // Neutral air: frames 4-27.
    characterIds: IDS,
    actionStateId: 0xd1,
    firstActiveFrame: 5,
    lastActiveFrame: 28,
    poseFrame: 9,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,2,322;0,0,68,398;1,0,86,422;2,0,130,482;2,0,143,419;1,-1,-3,452;5,-1,-127,430;6,-1,-234,411;7,-1,-262,351;1,1,140,340;9,1,110,249;10,1,83,169;11,1,59,109;0,-1,-55,261;13,-1,-219,220;14,-1,-24,179;15,-1,64,112;0,1,-42,254;17,1,120,258;18,1,312,262;19,1,296,335",
  },
  {
    // Forward air: frames 7-28.
    characterIds: IDS,
    actionStateId: 0xd2,
    firstActiveFrame: 8,
    lastActiveFrame: 29,
    poseFrame: 10,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,-2,387;0,0,-21,465;1,0,-24,488;2,0,-32,545;2,0,5,492;1,-1,-54,496;5,-1,62,504;6,-1,-19,447;7,-1,-75,450;1,1,9,432;9,1,10,347;10,1,-94,333;11,1,-154,331;0,-1,34,317;13,-1,-48,219;14,-1,-114,162;15,-1,-218,115;0,1,81,354;17,1,244,317;18,1,438,274;19,1,498,224",
  },
  {
    // Back air: frames 7-18.
    characterIds: IDS,
    actionStateId: 0xd3,
    firstActiveFrame: 8,
    lastActiveFrame: 19,
    poseFrame: 8,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,-69,357;0,0,-122,440;1,0,-132,470;2,0,-155,545;2,0,-177,495;1,-1,-201,413;5,-1,-397,320;6,-1,-568,240;7,-1,-572,317;1,1,-41,468;9,1,32,466;10,1,91,461;11,1,53,468;0,-1,-10,294;13,-1,136,217;14,-1,-29,105;15,-1,-10,-8;0,1,-17,302;17,1,145,334;18,1,-12,212;19,1,16,140",
  },
  {
    // Up air: frames 5-13.
    characterIds: IDS,
    actionStateId: 0xd4,
    firstActiveFrame: 6,
    lastActiveFrame: 14,
    poseFrame: 9,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,-35,515;0,0,-21,410;1,0,-3,384;2,0,42,319;2,0,-22,328;1,-1,-35,420;5,-1,-120,338;6,-1,-99,228;7,-1,-55,201;1,1,-10,402;9,1,-121,349;10,1,-118,238;11,1,-90,178;0,-1,24,574;13,-1,13,743;14,-1,7,943;15,-1,-58,1034;0,1,11,581;17,1,-134,591;18,1,0,711;19,1,45,766",
  },
  {
    // Down air: frames 7-24.
    characterIds: IDS,
    actionStateId: 0xd5,
    firstActiveFrame: 8,
    lastActiveFrame: 25,
    poseFrame: 12,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,13,302;0,0,-72,330;1,0,-92,345;2,0,-143,380;2,0,-110,401;1,-1,-148,327;5,-1,-214,252;6,-1,-185,336;7,-1,-134,376;1,1,6,337;9,1,34,312;10,1,132,363;11,1,178,398;0,-1,7,219;13,-1,22,51;14,-1,39,-149;15,-1,111,-90;0,1,47,224;17,1,52,56;18,1,55,-143;19,1,94,-116",
  },
  {
    // Third jab: frames 5-9.
    characterIds: IDS,
    actionStateId: 0xdc,
    firstActiveFrame: 6,
    lastActiveFrame: 10,
    poseFrame: 8,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,99,442;0,0,63,529;1,0,59,560;2,0,53,638;2,0,104,598;1,-1,77,518;5,-1,92,391;6,-1,158,479;7,-1,150,535;1,1,54,541;9,1,-28,464;10,1,76,431;11,1,137,459;0,-1,141,365;13,-1,78,222;14,-1,-62,80;15,-1,3,-14;0,1,167,400;17,1,316,438;18,1,216,307;19,1,268,254",
  },
  {
    // Rapid jab: frames 5-37 of every 40.
    characterIds: IDS,
    actionStateId: 0xde,
    firstActiveFrame: 5,
    lastActiveFrame: 37,
    poseFrame: 21,
    counterOffset: 1,
    loopFrames: 40,
    jointNames: FALCON_JOINTS,
    joints:
      "-1,0,205,353;0,0,227,428;1,0,239,450;2,0,253,518;2,0,292,471;1,-1,141,424;5,-1,34,431;6,-1,83,366;7,-1,121,400;1,1,315,429;9,1,442,419;10,1,550,410;11,1,605,392;0,-1,149,293;13,-1,145,193;14,-1,-6,69;15,-1,-2,3;0,1,216,278;17,1,342,174;18,1,220,53;19,1,259,4",
  },
];
