// Ness's attack poses, one per move (see ../attackSkeletons.ts).
import type { AttackSkeleton } from "../attackSkeletons.js";

/** Ness, then the Smash Remix versions of him whose pose and timing match. */
const IDS = [0x0b, 0x19, 0x25];

const NESS_JOINTS =
  "pelvis,neck,head_top,face_front,l_shoulder,l_elbow,l_hand,l_hand_tip,r_shoulder,r_elbow,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe";

const NESS_BAT_JOINTS =
  "pelvis,neck,head_top,face_front,l_shoulder,l_elbow,l_hand,l_hand_tip,r_shoulder,r_elbow,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe,bat_tip";

const NESS_YOYO_JOINTS =
  "pelvis,neck,head_top,face_front,l_shoulder,l_elbow,l_hand,l_hand_tip,r_shoulder,r_elbow,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe,yoyo";

export const NESS_ATTACKS: readonly AttackSkeleton[] = [
  {
    // Get-up attack from face down: frames 20-26.
    characterIds: IDS,
    actionStateId: 0x4f,
    firstActiveFrame: 21,
    lastActiveFrame: 27,
    poseFrame: 21,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-174,119;0,0,-355,85;1,0,-431,396;1,0,-268,308;1,-1,-265,63;4,-1,-227,63;5,-1,-221,99;6,-1,-244,134;1,1,-261,63;8,1,-227,39;9,1,-222,76;10,1,-214,105;0,-1,-167,98;12,-1,-119,66;13,-1,-63,25;14,-1,-7,18;0,1,-167,98;16,1,-121,63;17,1,-67,23;18,1,-10,16",
  },
  {
    // Get-up attack from face up: frames 20-25.
    characterIds: IDS,
    actionStateId: 0x50,
    firstActiveFrame: 21,
    lastActiveFrame: 26,
    poseFrame: 21,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-235,107;0,0,-157,107;1,0,53,117;1,0,-45,139;1,-1,-179,160;4,-1,-195,186;5,-1,-191,221;6,-1,-158,250;1,1,-179,53;8,1,-141,44;9,1,-107,35;10,1,-94,61;0,-1,-256,140;12,-1,-308,156;13,-1,-370,177;14,-1,-393,202;0,1,-257,74;16,1,-314,67;17,1,-382,61;18,1,-412,65",
  },
  {
    // Fast ledge attack (under 100%), after climbing up: frames 5-10.
    characterIds: IDS,
    actionStateId: 0x5d,
    firstActiveFrame: 5,
    lastActiveFrame: 10,
    poseFrame: 8,
    counterOffset: 1,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-16,157;0,0,-84,85;1,0,-232,-70;1,0,-143,41;1,-1,-96,153;4,-1,-117,190;5,-1,-140,219;6,-1,-183,229;1,1,-24,74;8,1,-42,29;9,1,-65,5;10,1,-56,-34;0,-1,-20,199;12,-1,23,226;13,-1,104,303;14,-1,167,385;0,1,26,151;16,1,72,185;17,1,144,263;18,1,212,349",
  },
  {
    // Slow ledge attack (100% and over), after climbing up: frames 4-9.
    characterIds: IDS,
    actionStateId: 0x5f,
    firstActiveFrame: 4,
    lastActiveFrame: 9,
    poseFrame: 6,
    counterOffset: 1,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-1,96;0,0,-38,116;1,0,-8,290;1,0,67,198;1,-1,-72,115;4,-1,-82,86;5,-1,-90,60;6,-1,-122,52;1,1,20,100;8,1,45,131;9,1,66,159;10,1,73,179;0,-1,-32,76;12,-1,-84,51;13,-1,-52,50;14,-1,-106,28;0,1,31,73;16,1,85,94;17,1,198,137;18,1,282,119",
  },
  {
    // Jab: frames 2-3.
    characterIds: IDS,
    actionStateId: 0xbe,
    firstActiveFrame: 3,
    lastActiveFrame: 4,
    poseFrame: 4,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,131,123;0,0,201,158;1,0,364,283;1,0,347,161;1,-1,201,113;4,-1,236,115;5,-1,309,121;6,-1,401,151;1,1,162,184;8,1,125,198;9,1,92,209;10,1,55,232;0,-1,149,102;12,-1,189,61;13,-1,141,11;14,-1,186,3;0,1,106,101;16,1,55,74;17,1,-5,41;18,1,34,23",
  },
  {
    // Second jab: frames 3-5.
    characterIds: IDS,
    actionStateId: 0xbf,
    firstActiveFrame: 4,
    lastActiveFrame: 6,
    poseFrame: 4,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,130,122;0,0,205,145;1,0,410,193;1,0,355,90;1,-1,180,165;4,-1,149,179;5,-1,122,190;6,-1,111,226;1,1,188,111;8,1,212,115;9,1,398,107;10,1,444,144;0,-1,148,101;12,-1,191,63;13,-1,144,12;14,-1,190,3;0,1,105,100;16,1,53,74;17,1,-8,43;18,1,34,24",
  },
  {
    // Dash attack: frames 8-25.
    characterIds: IDS,
    actionStateId: 0xc0,
    firstActiveFrame: 8,
    lastActiveFrame: 25,
    poseFrame: 12,
    counterOffset: 1,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,22,91;0,0,57,153;1,0,96,362;1,0,171,264;1,-1,67,126;4,-1,109,125;5,-1,204,123;6,-1,187,260;1,1,67,125;8,1,110,126;9,1,207,127;10,1,208,256;0,-1,4,80;12,-1,62,78;13,-1,66,9;14,-1,115,-6;0,1,4,79;16,1,-10,24;17,1,-71,58;18,1,-103,4",
  },
  {
    // Forward tilt, angled up: frames 7-11.
    characterIds: IDS,
    actionStateId: 0xc1,
    firstActiveFrame: 8,
    lastActiveFrame: 12,
    poseFrame: 10,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-7,188;0,0,-81,167;1,0,-269,67;1,0,-158,44;1,-1,-52,125;4,-1,-66,90;5,-1,-77,59;6,-1,-108,47;1,1,-69,220;8,1,-60,252;9,1,-52,281;10,1,-56,293;0,-1,-29,154;12,-1,-61,106;13,-1,-101,52;14,-1,-120,-4;0,1,30,183;16,1,78,209;17,1,147,252;18,1,255,302",
  },
  {
    // Forward tilt: frames 7-11.
    characterIds: IDS,
    actionStateId: 0xc3,
    firstActiveFrame: 8,
    lastActiveFrame: 12,
    poseFrame: 10,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-7,188;0,0,-83,182;1,0,-288,125;1,0,-184,77;1,-1,-65,137;4,-1,-85,105;5,-1,-103,76;6,-1,-135,69;1,1,-59,230;8,1,-43,259;9,1,-29,285;10,1,-30,296;0,-1,-41,166;12,-1,-70,117;13,-1,-105,58;14,-1,-117,0;0,1,24,166;16,1,79,170;17,1,160,180;18,1,278,175",
  },
  {
    // Forward tilt, angled down: frames 7-11.
    characterIds: IDS,
    actionStateId: 0xc5,
    firstActiveFrame: 8,
    lastActiveFrame: 12,
    poseFrame: 10,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-7,168;0,0,-43,235;1,0,-182,390;1,0,-155,282;1,-1,-81,193;4,-1,-111,198;5,-1,-138,202;6,-1,-149,231;1,1,15,238;8,1,55,242;9,1,91,246;10,1,114,259;0,-1,-47,167;12,-1,-77,117;13,-1,-114,58;14,-1,-143,7;0,1,8,132;16,1,64,116;17,1,141,92;18,1,257,60",
  },
  {
    // Up tilt: frames 5-19.
    characterIds: IDS,
    actionStateId: 0xc7,
    firstActiveFrame: 6,
    lastActiveFrame: 20,
    poseFrame: 11,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-7,314;0,0,-29,388;1,0,-180,476;1,0,-91,525;1,-1,10,368;4,-1,26,407;5,-1,51,472;6,-1,20,571;1,1,-56,367;8,1,-58,407;9,1,-61,473;10,1,-98,573;0,-1,13,293;12,-1,18,235;13,-1,21,167;14,-1,36,110;0,1,-30,292;16,1,-39,235;17,1,-46,166;18,1,-51,110",
  },
  {
    // Down tilt: frames 4-8.
    characterIds: IDS,
    actionStateId: 0xc9,
    firstActiveFrame: 5,
    lastActiveFrame: 9,
    poseFrame: 7,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,45,80;0,0,-18,127;1,0,-62,262;1,0,16,167;1,-1,18,133;4,-1,28,117;5,-1,62,133;6,-1,82,171;1,1,-19,93;8,1,-58,93;9,1,-92,93;10,1,-115,105;0,-1,57,62;12,-1,113,48;13,-1,217,25;14,-1,290,4;0,1,48,56;16,1,30,32;17,1,10,6;18,1,24,65",
  },
  {
    // Forward smash: frames 18-21.
    characterIds: IDS,
    actionStateId: 0xcc,
    firstActiveFrame: 19,
    lastActiveFrame: 22,
    poseFrame: 21,
    jointNames: NESS_BAT_JOINTS,
    joints:
      "-1,0,75,108;0,0,97,182;1,0,122,393;1,0,203,300;1,-1,50,179;4,-1,91,168;5,-1,126,158;6,-1,166,158;1,1,131,144;8,1,164,148;9,1,193,151;10,1,220,169;0,-1,69,86;12,-1,126,77;13,-1,134,8;14,-1,182,24;0,1,60,91;16,1,39,43;17,1,-28,50;18,1,-59,1;10,0,563,84",
  },
  {
    // Up smash: frames 13-25.
    characterIds: IDS,
    actionStateId: 0xcf,
    firstActiveFrame: 14,
    lastActiveFrame: 26,
    poseFrame: 19,
    jointNames: NESS_YOYO_JOINTS,
    joints:
      "-1,0,-6,102;0,0,-9,179;1,0,-10,390;1,0,32,296;1,-1,23,168;4,-1,56,155;5,-1,85,143;6,-1,115,161;1,1,-40,146;8,1,-60,175;9,1,-76,202;10,1,-93,233;0,-1,25,87;12,-1,65,56;13,-1,47,12;14,-1,105,6;0,1,-36,76;16,1,-16,54;17,1,-67,9;18,1,-16,2;10,0,26,629",
  },
  {
    // Down smash: frames 13-52.
    characterIds: IDS,
    actionStateId: 0xd0,
    firstActiveFrame: 14,
    lastActiveFrame: 53,
    poseFrame: 33,
    jointNames: NESS_YOYO_JOINTS,
    joints:
      "-1,0,9,102;0,0,22,177;1,0,100,359;1,0,143,244;1,-1,-29,157;4,-1,-69,146;5,-1,-78,148;6,-1,-69,174;1,1,66,154;8,1,106,146;9,1,142,139;10,1,162,126;0,-1,-25,83;12,-1,27,76;13,-1,34,7;14,-1,90,3;0,1,34,82;16,1,-20,61;17,1,-84,36;18,1,-49,-16;10,0,717,73",
  },
  {
    // Neutral air: frames 5-40.
    characterIds: IDS,
    actionStateId: 0xd1,
    firstActiveFrame: 6,
    lastActiveFrame: 41,
    poseFrame: 14,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,0,64;0,0,-17,138;1,0,-11,351;1,0,46,264;1,-1,28,117;4,-1,61,142;5,-1,89,165;6,-1,109,201;1,1,-53,117;8,1,-84,127;9,1,-94,154;10,1,-100,198;0,-1,32,44;12,-1,82,47;13,-1,167,47;14,-1,187,127;0,1,-18,44;16,1,-36,32;17,1,-61,9;18,1,-84,93",
  },
  {
    // Forward air: frames 10-26.
    characterIds: IDS,
    actionStateId: 0xd2,
    firstActiveFrame: 11,
    lastActiveFrame: 27,
    poseFrame: 15,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,91,65;0,0,124,118;1,0,142,330;1,0,226,240;1,-1,140,92;4,-1,178,94;5,-1,221,97;6,-1,245,217;1,1,141,92;8,1,184,95;9,1,231,97;10,1,248,228;0,-1,75,50;12,-1,117,10;13,-1,57,-23;14,-1,64,-81;0,1,76,50;16,1,22,28;17,1,-40,58;18,1,-88,18",
  },
  {
    // Back air: frames 10-19.
    characterIds: IDS,
    actionStateId: 0xd3,
    firstActiveFrame: 11,
    lastActiveFrame: 20,
    poseFrame: 13,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-165,64;0,0,-59,171;1,0,72,348;1,0,105,228;1,-1,-88,145;4,-1,-62,142;5,-1,-24,140;6,-1,21,155;1,1,-89,145;8,1,-56,141;9,1,-27,138;10,1,-4,144;0,-1,-161,85;12,-1,-224,76;13,-1,-305,113;14,-1,-359,61;0,1,-161,85;16,1,-221,87;17,1,-307,107;18,1,-367,55",
  },
  {
    // Up air: frames 8-16.
    characterIds: IDS,
    actionStateId: 0xd4,
    firstActiveFrame: 9,
    lastActiveFrame: 17,
    poseFrame: 11,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,-6,138;0,0,22,211;1,0,-44,461;1,0,87,406;1,-1,17,190;4,-1,11,192;5,-1,45,193;6,-1,84,212;1,1,11,190;8,1,-11,188;9,1,6,186;10,1,31,192;0,-1,8,120;12,-1,32,70;13,-1,-26,33;14,-1,-24,-18;0,1,4,120;16,1,25,68;17,1,-24,29;18,1,-26,-21",
  },
  {
    // Down air: frames 4-20.
    characterIds: IDS,
    actionStateId: 0xd5,
    firstActiveFrame: 5,
    lastActiveFrame: 21,
    poseFrame: 9,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,0,64;0,0,-60,113;1,0,-69,267;1,0,-42,148;1,-1,-12,126;4,-1,21,152;5,-1,50,175;6,-1,38,211;1,1,-73,72;8,1,-109,68;9,1,-141,65;10,1,-177,69;0,-1,37,69;12,-1,22,-19;13,-1,4,-124;14,-1,80,-170;0,1,-8,26;16,1,44,34;17,1,110,15;18,1,112,65",
  },
  {
    // Third jab: frames 6-11.
    characterIds: IDS,
    actionStateId: 0xdc,
    firstActiveFrame: 7,
    lastActiveFrame: 12,
    poseFrame: 8,
    jointNames: NESS_JOINTS,
    joints:
      "-1,0,147,154;0,0,101,217;1,0,45,373;1,0,141,295;1,-1,73,170;4,-1,31,170;5,-1,-7,170;6,-1,-39,196;1,1,155,229;8,1,184,257;9,1,209,281;10,1,212,319;0,-1,134,117;12,-1,98,72;13,-1,52,20;14,-1,67,9;0,1,185,154;16,1,243,158;17,1,376,163;18,1,494,167",
  },
];
