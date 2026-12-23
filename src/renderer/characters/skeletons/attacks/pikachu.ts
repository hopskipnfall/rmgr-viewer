// Pikachu's attack poses, one per move (see ../attackSkeletons.ts).
import type { AttackSkeleton } from "../attackSkeletons.js";

const PIKACHU_JOINTS =
  "pelvis,chest,neck,head_top,face_front,l_shoulder,l_hand,l_hand_tip,r_shoulder,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe,tail1,tail_tip,ear1_base,ear1_tip,ear2_base,ear2_tip";

/** Pikachu, then Remix's polygon, E and J versions. */
const PIKACHUS = [0x09, 0x17, 0x2d, 0x32];

export const PIKACHU_ATTACKS: readonly AttackSkeleton[] = [
  {
    // Get-up attack from face down: in front on frames 18-20, then behind on 24-26.
    characterIds: PIKACHUS,
    actionStateId: 0x4f,
    firstActiveFrame: 18,
    lastActiveFrame: 26,
    poseFrame: 18,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,109,114;0,0,171,153;1,0,228,162;2,0,338,172;2,0,297,56;2,-1,200,77;5,-1,183,56;6,-1,179,75;2,1,191,73;8,1,164,53;9,1,171,82;0,-1,105,94;11,-1,94,38;12,-1,23,40;13,-1,67,6;0,1,106,94;15,1,89,44;16,1,13,46;17,1,55,2;0,0,26,159;19,0,-42,503;2,0,311,180;21,0,303,243;2,0,312,180;23,0,304,248",
  },
  {
    // Get-up attack from face up: behind on frames 13-15, then in front on 19-21.
    characterIds: PIKACHUS,
    actionStateId: 0x50,
    firstActiveFrame: 13,
    lastActiveFrame: 21,
    poseFrame: 14,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,-173,96;0,0,-109,129;1,0,-77,172;2,0,-31,263;2,0,-108,205;2,-1,-198,193;5,-1,-191,219;6,-1,-199,184;2,1,-28,47;8,1,-13,23;9,1,-30,26;0,-1,-217,143;11,-1,-292,128;12,-1,-388,110;13,-1,-476,108;0,1,-159,52;15,1,-237,43;16,1,-335,32;17,1,-424,31;0,0,-200,28;19,0,-302,321;2,0,-82,276;21,0,-73,335;2,0,10,209;23,0,108,161",
  },
  {
    // Fast ledge attack (under 100%), after climbing up: a kick on frames 4-9.
    characterIds: PIKACHUS,
    actionStateId: 0x5d,
    firstActiveFrame: 4,
    lastActiveFrame: 9,
    poseFrame: 7,
    counterOffset: 1,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,-29,119;0,0,-78,174;1,0,-64,225;2,0,-63,324;2,0,-2,239;2,-1,-71,148;5,-1,-80,114;6,-1,-52,136;2,1,38,193;8,1,62,218;9,1,47,200;0,-1,-26,101;11,-1,20,99;12,-1,48,29;13,-1,83,44;0,1,6,134;15,1,86,99;16,1,188,55;17,1,243,104;0,0,-58,35;19,0,-190,151;2,0,-119,292;21,0,-111,389;2,0,-19,319;23,0,80,368",
  },
  {
    // Slow ledge attack (100% and over), after climbing up: the tail on frames 21-24.
    characterIds: PIKACHUS,
    actionStateId: 0x5f,
    firstActiveFrame: 21,
    lastActiveFrame: 24,
    poseFrame: 21,
    counterOffset: 1,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,0,109;0,0,-3,183;1,0,-36,228;2,0,-56,331;2,0,-136,246;2,-1,-39,170;5,-1,-57,156;6,-1,-46,150;2,1,-100,165;8,1,-132,150;9,1,-97,152;0,-1,-17,95;11,-1,-29,36;12,-1,46,34;13,-1,-4,-2;0,1,-12,95;15,1,22,52;16,1,73,16;17,1,16,6;0,0,84,66;19,0,433,106;2,0,-78,320;21,0,-112,405;2,0,-8,300;23,0,74,346",
  },
  {
    // Jab, a headbutt. Pikachu repeats this one rather than having a second jab. J and J
    // Pikachu differ only in knockback.
    characterIds: PIKACHUS,
    actionStateId: 0xbe,
    firstActiveFrame: 3,
    lastActiveFrame: 6,
    poseFrame: 4,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,149,113;0,0,216,143;1,0,266,112;2,0,340,31;2,0,223,-6;2,-1,204,63;5,-1,201,81;6,-1,187,55;2,1,214,72;8,1,209,85;9,1,221,56;0,-1,138,91;11,-1,84,65;12,-1,14,34;13,-1,57,0;0,1,147,98;15,1,92,74;16,1,23,44;17,1,55,-10;0,0,74,170;19,0,-279,167;2,0,326,56;21,0,410,122;2,0,334,58;23,0,421,126",
  },
  {
    // Dash attack, the body flung forward. J and J Pikachu differ only in knockback.
    characterIds: PIKACHUS,
    actionStateId: 0xc0,
    firstActiveFrame: 5,
    lastActiveFrame: 19,
    poseFrame: 8,
    counterOffset: 1,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,-24,254;0,0,48,264;1,0,90,251;2,0,186,235;2,0,90,178;2,-1,20,295;5,-1,4,318;6,-1,-1,299;2,1,44,148;8,1,20,127;9,1,30,161;0,-1,-40,304;11,-1,-93,333;12,-1,-113,327;13,-1,-153,326;0,1,-30,187;15,1,-80,168;16,1,-122,206;17,1,-181,186;0,0,-82,282;19,0,-396,343;2,0,157,292;21,0,164,406;2,0,177,196;23,0,191,145",
  },
  {
    // Forward tilt angled up. 11%; J and J Pikachu 9%.
    characterIds: PIKACHUS,
    actionStateId: 0xc1,
    firstActiveFrame: 6,
    lastActiveFrame: 15,
    poseFrame: 7,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,112,180;0,0,52,149;1,0,22,109;2,0,-65,149;2,0,26,110;2,-1,24,44;5,-1,-4,22;6,-1,32,27;2,1,15,43;8,1,-11,21;9,1,16,25;0,-1,138,211;11,-1,207,278;12,-1,294,363;13,-1,406,440;0,1,124,140;15,1,204,194;16,1,305,262;17,1,421,335;0,0,102,259;19,0,-228,371;2,0,-26,196;21,0,-28,294;2,0,-74,85;23,0,-148,21",
  },
  {
    // Forward tilt.
    characterIds: PIKACHUS,
    actionStateId: 0xc3,
    firstActiveFrame: 6,
    lastActiveFrame: 15,
    poseFrame: 7,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,112,180;0,0,46,158;1,0,9,123;2,0,-77,176;2,0,2,126;2,-1,-3,60;5,-1,-20,28;6,-1,6,49;2,1,-2,57;8,1,-22,28;9,1,1,43;0,-1,137,208;11,-1,223,220;12,-1,333,236;13,-1,454,226;0,1,123,137;15,1,209,150;16,1,318,168;17,1,441,175;0,0,118,258;19,0,-133,504;2,0,-30,217;21,0,-24,316;2,0,-93,114;23,0,-180,61",
  },
  {
    // Forward tilt angled down. 9%; J and J Pikachu 10%.
    characterIds: PIKACHUS,
    actionStateId: 0xc5,
    firstActiveFrame: 6,
    lastActiveFrame: 15,
    poseFrame: 7,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,112,123;0,0,41,143;1,0,-6,115;2,0,-84,166;2,0,-10,93;2,-1,-38,54;5,-1,-35,24;6,-1,-30,38;2,1,-13,53;8,1,-29,24;9,1,-10,53;0,-1,128,143;11,-1,213,124;12,-1,321,101;13,-1,441,75;0,1,114,72;15,1,199,52;16,1,307,27;17,1,429,28;0,0,177,176;19,0,268,492;2,0,-33,205;21,0,-15,289;2,0,-107,111;23,0,-199,59",
  },
  {
    // Up tilt, tail overhead. The same in the US and Japanese games and for Smash Remix's
    // Pikachu, polygon, E and J versions (E differs only in knockback).
    characterIds: PIKACHUS,
    actionStateId: 0xc7,
    firstActiveFrame: 6,
    lastActiveFrame: 15,
    poseFrame: 10,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,-24,160;0,0,-6,156;1,0,-1,107;2,0,75,153;2,0,120,87;2,-1,30,48;5,-1,47,18;6,-1,15,34;2,1,-76,55;8,1,-76,19;9,1,-64,46;0,-1,35,139;11,-1,62,86;12,-1,97,18;13,-1,104,-11;0,1,-92,152;15,1,-95,99;16,1,-98,32;17,1,-111,4;0,0,-26,244;19,0,-88,692;2,0,50,195;21,0,153,243;2,0,49,96;23,0,130,25",
  },
  {
    // Down tilt, the tail along the ground.
    characterIds: PIKACHUS,
    actionStateId: 0xc9,
    firstActiveFrame: 7,
    lastActiveFrame: 14,
    poseFrame: 10,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,29,84;0,0,-49,91;1,0,-106,75;2,0,-151,157;2,0,-188,82;2,-1,-90,40;5,-1,-116,26;6,-1,-106,30;2,1,-55,23;8,1,-31,0;9,1,-66,11;0,-1,60,74;11,-1,31,38;12,-1,106,13;13,-1,46,2;0,1,24,67;15,1,80,40;16,1,160,22;17,1,110,14;0,0,90,147;19,0,484,4;2,0,-189,132;21,0,-249,123;2,0,-80,152;23,0,-8,226",
  },
  {
    // Forward smash: one hitbox on frames 22-25, then the shock in front on 26-43. E Pikachu
    // does 20% for 18%, and J and J Pikachu's shock is two hitboxes for three.
    characterIds: PIKACHUS,
    actionStateId: 0xcc,
    firstActiveFrame: 22,
    lastActiveFrame: 43,
    poseFrame: 28,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,86,127;0,0,152,160;1,0,197,125;2,0,256,214;2,0,323,116;2,-1,148,100;5,-1,154,117;6,-1,159,118;2,1,150,129;8,1,154,140;9,1,160,113;0,-1,84,101;11,-1,25,91;12,-1,-50,78;13,-1,-34,20;0,1,78,114;15,1,128,84;16,1,124,13;17,1,180,-10;0,0,8,179;19,0,-125,484;2,0,234,182;21,0,190,196;2,0,233,216;23,0,182,278",
  },
  {
    // Up smash, the tail overhead. 18% on frames 11-13, then 9% on 14-19.
    characterIds: PIKACHUS,
    actionStateId: 0xcf,
    firstActiveFrame: 11,
    lastActiveFrame: 19,
    poseFrame: 15,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,-43,350;0,0,11,300;1,0,35,248;2,0,143,228;2,0,73,128;2,-1,-9,263;5,-1,-17,257;6,-1,-16,242;2,1,-3,261;8,1,-15,250;9,1,-18,243;0,-1,-65,349;11,-1,-104,391;12,-1,-82,462;13,-1,-142,478;0,1,-62,348;15,1,-78,406;16,1,-99,478;17,1,-139,526;0,0,-21,442;19,0,3,794;2,0,118,242;21,0,152,199;2,0,122,244;23,0,147,220",
  },
  {
    // Down smash, a spin: 16% on frames 11-14, then 13% on 26-29, with no hitbox between.
    characterIds: PIKACHUS,
    actionStateId: 0xd0,
    firstActiveFrame: 11,
    lastActiveFrame: 29,
    poseFrame: 11,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,72,132;0,0,2,149;1,0,-58,155;2,0,-156,200;2,0,-84,154;2,-1,-12,52;5,-1,0,26;6,-1,-31,43;2,1,44,242;8,1,60,269;9,1,60,246;0,-1,61,74;11,-1,158,67;12,-1,272,68;13,-1,399,39;0,1,94,180;15,1,187,156;16,1,281,139;17,1,398,93;0,0,157,130;19,0,-135,268;2,0,-172,149;21,0,-254,153;2,0,-98,235;23,0,-111,309",
  },
  {
    // Neutral air. 14% on frames 4-11, then 11% on 12-29.
    characterIds: PIKACHUS,
    actionStateId: 0xd1,
    firstActiveFrame: 4,
    lastActiveFrame: 29,
    poseFrame: 8,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,-49,214;0,0,-69,277;1,0,-68,328;2,0,-58,428;2,0,1,338;2,-1,-170,261;5,-1,-204,274;6,-1,-181,250;2,1,39,306;8,1,69,325;9,1,58,294;0,-1,-106,200;11,-1,-71,160;12,-1,-18,109;13,-1,-32,75;0,1,19,218;15,1,78,232;16,1,152,248;17,1,189,297;0,0,-52,135;19,0,-378,267;2,0,-115,399;21,0,-175,494;2,0,-17,419;23,0,2,532",
  },
  {
    // Forward air, a spinning drill: seven hits of two frames, a frame apart, from frame 8.
    characterIds: PIKACHUS,
    actionStateId: 0xd2,
    firstActiveFrame: 8,
    lastActiveFrame: 27,
    poseFrame: 14,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,35,194;0,0,105,212;1,0,161,206;2,0,265,235;2,0,250,116;2,-1,85,153;5,-1,54,136;6,-1,76,161;2,1,110,215;8,1,74,218;9,1,103,234;0,-1,41,127;11,-1,-18,116;12,-1,-93,102;13,-1,-154,87;0,1,11,253;15,1,-48,240;16,1,-121,224;17,1,-169,189;0,0,-28,189;19,0,-351,77;2,0,207,233;21,0,145,298;2,0,226,271;23,0,183,376",
  },
  {
    // Back air, the hind leg straight out behind. Two strengths: 16% on frames 11-14, then 14%
    // on frames 15-22. Identical in the same versions as the up tilt.
    characterIds: PIKACHUS,
    actionStateId: 0xd3,
    firstActiveFrame: 11,
    lastActiveFrame: 22,
    poseFrame: 12,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,-130,196;0,0,-60,215;1,0,-11,202;2,0,32,242;2,0,-59,160;2,-1,-112,236;5,-1,-145,250;6,-1,-125,221;2,1,-7,121;8,1,25,104;9,1,-9,99;0,-1,-145,192;11,-1,-225,192;12,-1,-326,194;13,-1,-426,198;0,1,-135,165;15,1,-83,138;16,1,-82,62;17,1,-35,23;0,0,-195,261;19,0,46,520;2,0,-12,283;21,0,61,370;2,0,69,193;23,0,175,172",
  },
  {
    // Up air, the tail swung over from behind.
    characterIds: PIKACHUS,
    actionStateId: 0xd4,
    firstActiveFrame: 4,
    lastActiveFrame: 11,
    poseFrame: 7,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,2,269;0,0,18,197;1,0,-17,156;2,0,-94,95;2,0,-38,176;2,-1,34,175;5,-1,11,167;6,-1,14,176;2,1,-97,244;8,1,-126,243;9,1,-91,236;0,-1,13,289;11,-1,-26,309;12,-1,-75,367;13,-1,-121,387;0,1,-40,271;15,1,-96,265;16,1,-154,313;17,1,-216,312;0,0,66,327;19,0,399,673;2,0,-38,63;21,0,-96,-34;2,0,-120,147;23,0,-226,111",
  },
  {
    // Down air, a spin. 13%; E Pikachu 14%.
    characterIds: PIKACHUS,
    actionStateId: 0xd5,
    firstActiveFrame: 9,
    lastActiveFrame: 26,
    poseFrame: 12,
    jointNames: PIKACHU_JOINTS,
    joints:
      "-1,0,11,124;0,0,-6,51;1,0,6,-6;2,0,-5,-107;2,0,9,-119;2,-1,-83,52;5,-1,-84,88;6,-1,-67,62;2,1,110,72;8,1,115,108;9,1,116,75;0,-1,-3,122;11,-1,0,183;12,-1,-22,259;13,-1,-32,318;0,1,56,145;15,1,50,207;16,1,10,272;17,1,-8,322;0,0,-49,195;19,0,-13,556;2,0,-65,-64;21,0,-129,0;2,0,58,-66;23,0,122,-3",
  },
];
