// Jigglypuff's poses for moving, shielding, being launched and being thrown
// (see ../actionSkeletons.ts).
import type { ActionSkeleton } from "../actionSkeletons.js";

/** Jigglypuff, then the Smash Remix versions of the same fighter. */
const IDS = [0x0a, 0x18, 0x2e, 0x2f];

const JOINTS =
  "body,head_top,face_front,l_shoulder,l_hand,l_hand_tip,r_shoulder,r_hand,r_hand_tip,l_foot,l_toe,r_foot,r_toe";

export const JIGGLYPUFF_MOVEMENT: readonly ActionSkeleton[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 14,
    jointNames: JOINTS,
    joints:
      "-1,0,99,283;0,0,190,421;0,0,174,211;0,-1,160,205;3,-1,135,150;4,-1,125,114;0,1,34,268;6,1,44,207;7,1,59,170;0,-1,119,249;9,-1,107,98;0,1,-8,243;11,1,-149,236",
  },
  {
    // Running, the other stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [11, 20],
    poseFrame: 12,
    counterOffset: 1,
    loopFrames: 20,
    jointNames: JOINTS,
    joints:
      "-1,0,100,262;0,0,192,400;0,0,175,189;0,-1,161,183;3,-1,155,133;4,-1,159,105;0,1,34,247;6,1,38,186;7,1,49,149;0,-1,24,212;9,-1,-127,233;0,1,101,198;11,1,114,56",
  },
  {
    // Running, one stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [1, 10],
    poseFrame: 3,
    counterOffset: 1,
    loopFrames: 20,
    jointNames: JOINTS,
    joints:
      "-1,0,100,238;0,0,187,369;0,0,179,165;0,-1,164,159;3,-1,159,111;4,-1,164,84;0,1,34,226;6,1,41,167;7,1,53,131;0,-1,127,198;9,-1,138,51;0,1,17,228;11,1,-114,172",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 4,
    jointNames: JOINTS,
    joints:
      "-1,0,100,128;0,0,243,255;0,0,147,12;0,-1,98,65;3,-1,150,40;4,-1,184,14;0,1,63,80;6,1,-4,28;7,1,-47,-18;0,-1,4,62;9,-1,146,-4;0,1,8,137;11,1,-84,33",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    jointNames: JOINTS,
    joints:
      "-1,0,-6,267;0,0,-54,420;0,0,155,279;0,-1,50,320;3,-1,86,386;4,-1,117,431;0,1,-13,295;6,1,-52,328;7,1,-84,339;0,-1,-61,187;9,-1,52,79;0,1,-71,189;11,1,-19,62",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [18, 19],
    poseFrame: 19,
    counterOffset: 1,
    jointNames: JOINTS,
    joints:
      "-1,0,100,272;0,0,191,411;0,0,175,179;0,-1,161,197;3,-1,155,150;4,-1,162,123;0,1,34,243;6,1,38,186;7,1,51,152;0,-1,125,215;9,-1,122,68;0,1,16,250;11,1,-124,234",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 17],
    poseFrame: 8,
    counterOffset: 1,
    jointNames: JOINTS,
    joints:
      "-1,0,80,120;0,0,193,207;0,0,105,41;0,-1,53,61;3,-1,72,23;4,-1,80,3;0,1,114,74;6,1,125,43;7,1,135,9;0,-1,-43,50;9,-1,-78,-3;0,1,62,45;11,1,133,12",
  },
  {
    // Crouching to jump.
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15, 0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 4,
    jointNames: JOINTS,
    joints:
      "-1,0,0,91;0,0,12,170;0,0,156,48;0,-1,76,134;3,-1,90,111;4,-1,94,89;0,1,-63,134;6,1,-81,111;7,1,-90,89;0,-1,-6,62;9,-1,133,4;0,1,-77,62;11,1,37,5",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 25,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,-49,316;0,0,152,171;0,-1,33,184;3,-1,43,223;4,-1,59,241;0,1,-78,178;6,1,-109,222;7,1,-136,245;0,-1,-35,101;9,-1,-1,-35;0,1,-111,98;11,1,-204,-20",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 17,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,48,309;0,0,143,74;0,-1,39,196;3,-1,75,220;4,-1,98,227;0,1,-45,204;6,1,-68,232;7,1,-90,240;0,-1,93,73;9,-1,177,-30;0,1,1,43;11,1,70,-117",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 2,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,69,297;0,0,128,52;0,-1,50,70;3,-1,88,29;4,-1,109,-5;0,1,-21,74;6,1,17,34;7,1,48,1;0,-1,-25,74;9,-1,24,-58;0,1,-92,74;11,1,-66,-51",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 2,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,69,297;0,0,128,53;0,-1,57,79;3,-1,82,30;4,-1,98,-12;0,1,26,82;6,1,52,34;7,1,58,-8;0,-1,77,80;9,-1,216,70;0,1,-19,79;11,1,50,65",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 2,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,38,302;0,0,144,76;0,-1,60,99;3,-1,112,48;4,-1,144,9;0,1,-26,96;6,1,40,62;7,1,89,29;0,-1,-87,168;9,-1,-191,223;0,1,-122,132;11,1,-228,147",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 11,
    jointNames: JOINTS,
    joints:
      "-1,0,0,0;0,0,0,241;0,0,80,-50;0,-1,13,29;3,-1,32,116;4,-1,40,187;0,1,-43,37;6,1,-44,123;7,1,-52,193;0,-1,18,-163;9,-1,44,-335;0,1,-16,-165;11,1,-37,-345",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 21,
    jointNames: JOINTS,
    joints:
      "-1,0,138,86;0,0,292,130;0,0,151,-42;0,-1,101,89;3,-1,86,80;4,-1,62,81;0,1,161,22;6,1,189,-15;7,1,196,-47;0,-1,83,194;9,-1,-19,309;0,1,26,114;11,1,-82,23",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 25,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,-138,239;0,0,11,116;0,-1,-112,150;3,-1,-164,129;4,-1,-198,99;0,1,-46,259;6,1,-59,313;7,1,-53,357;0,-1,57,44;9,-1,9,19;0,1,121,148;11,1,219,86",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 6,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,-116,290;0,0,-26,86;0,-1,-120,182;3,-1,-183,195;4,-1,-235,185;0,1,-9,280;6,1,-14,344;7,1,3,394;0,-1,-7,15;9,-1,-125,-44;0,1,143,146;11,1,202,217",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 6,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,209,158;0,0,-85,19;0,-1,74,158;3,-1,89,160;4,-1,109,147;0,1,178,158;6,1,257,161;7,1,319,149;0,-1,-183,151;9,-1,-331,232;0,1,-24,60;11,1,-133,-51",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 8,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,0,361;0,0,-46,115;0,-1,-58,281;3,-1,-103,328;4,-1,-146,352;0,1,58,280;6,1,103,328;7,1,148,346;0,-1,-69,44;9,-1,-120,-53;0,1,70,22;11,1,83,65",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 12,
    jointNames: JOINTS,
    joints:
      "-1,0,44,157;0,0,-30,297;0,0,203,205;0,-1,55,263;3,-1,64,306;4,-1,80,330;0,1,20,263;6,1,1,306;7,1,-12,331;0,-1,43,45;9,-1,-12,-82;0,1,-1,45;11,1,-47,-66",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 3,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,0,318;0,0,-56,124;0,-1,-46,247;3,-1,-83,289;4,-1,-123,311;0,1,46,247;6,1,83,290;7,1,122,311;0,-1,-89,68;9,-1,-204,91;0,1,89,68;11,1,180,77",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 10,
    jointNames: JOINTS,
    joints:
      "-1,0,0,360;0,0,-138,278;0,0,-51,511;0,-1,-9,326;3,-1,-27,288;4,-1,-55,267;0,1,-4,322;6,1,-33,291;7,1,-69,275;0,-1,107,380;9,-1,180,513;0,1,110,373;11,1,202,482",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 8,
    jointNames: JOINTS,
    joints:
      "-1,0,24,208;0,0,-19,53;0,0,-115,281;0,-1,-6,129;3,-1,-12,84;4,-1,-29,46;0,1,-5,129;6,1,-14,85;7,1,-34,49;0,-1,76,298;9,-1,2,435;0,1,76,298;11,1,8,422",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 8,
    jointNames: JOINTS,
    joints:
      "-1,0,0,204;0,0,79,64;0,0,-150,157;0,-1,20,123;3,-1,50,90;4,-1,71,53;0,1,13,119;6,1,44,86;7,1,63,48;0,-1,-5,310;9,-1,-133,391;0,1,-5,310;11,1,-125,388",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 18,
    jointNames: JOINTS,
    joints:
      "-1,0,-22,107;0,0,-65,11;0,0,-78,136;0,-1,-80,133;3,-1,-71,165;4,-1,-50,186;0,1,48,124;6,1,41,153;7,1,31,178;0,-1,-57,180;9,-1,-220,180;0,1,90,150;11,1,198,105",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 12,
    jointNames: JOINTS,
    joints:
      "-1,0,-66,164;0,0,-197,122;0,0,-110,118;0,-1,-114,111;3,-1,-63,124;4,-1,-29,149;0,1,-101,242;6,1,-67,261;7,1,-49,265;0,-1,57,130;9,-1,181,85;0,1,23,246;11,1,9,387",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 5,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,52,297;0,0,117,52;0,-1,142,165;3,-1,193,211;4,-1,199,243;0,1,-115,78;6,1,-85,62;7,1,-50,54;0,-1,47,62;9,-1,190,4;0,1,-85,72;11,1,-133,4",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb5],
    poseFrame: 6,
    jointNames: JOINTS,
    joints:
      "-1,0,0,-126;0,0,-158,-98;0,0,60,19;0,-1,-85,-111;3,-1,-54,-155;4,-1,-25,-189;0,1,-85,-111;6,1,-54,-155;7,1,-26,-189;0,-1,-21,-230;9,-1,-22,-379;0,1,-21,-230;11,1,-28,-371",
  },
  {
    // Swung by Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb6],
    poseFrame: 2,
    jointNames: JOINTS,
    joints:
      "-1,0,-116,-52;0,0,-193,89;0,0,34,-9;0,-1,-158,24;3,-1,-187,-7;4,-1,-209,-42;0,1,-158,24;6,1,-187,-7;7,1,-210,-42;0,-1,-222,-82;9,-1,-239,-233;0,1,-222,-81;11,1,-245,-221",
  },
  {
    // Caught in Fox's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb7],
    poseFrame: 1,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,0,318;0,0,153,124;0,-1,88,145;3,-1,135,85;4,-1,153,40;0,1,88,145;6,1,135,85;7,1,153,40;0,-1,-40,56;9,-1,99,0;0,1,-40,56;11,1,90,0",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 8,
    jointNames: JOINTS,
    joints:
      "-1,0,78,0;0,0,88,-173;0,0,192,50;0,-1,51,-69;3,-1,48,-105;4,-1,49,-117;0,1,66,-66;6,1,61,-103;7,1,67,-120;0,-1,58,108;9,-1,-7,248;0,1,36,100;11,1,-47,205",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 1,
    jointNames: JOINTS,
    joints:
      "-1,0,32,236;0,0,32,397;0,0,185,203;0,-1,32,333;3,-1,6,380;4,-1,-7,411;0,1,31,333;6,1,6,380;7,1,-7,411;0,-1,19,131;9,-1,-31,-15;0,1,19,131;11,1,-30,-3",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 8,
    jointNames: JOINTS,
    joints:
      "-1,0,95,189;0,0,7,323;0,0,241,245;0,-1,47,262;3,-1,15,228;4,-1,-10,192;0,1,47,261;6,1,15,228;7,1,-10,192;0,-1,-10,160;9,-1,-55,12;0,1,-10,160;11,1,-55,25",
  },
  {
    // Thrown by Fox's forward throw.
    characterIds: IDS,
    actionStateIds: [0xbb],
    poseFrame: 9,
    jointNames: JOINTS,
    joints:
      "-1,0,-126,-63;0,0,-206,76;0,0,23,-15;0,-1,-169,12;3,-1,-201,-23;4,-1,-225,-60;0,1,-169,12;6,1,-201,-23;7,1,-225,-60;0,-1,-231,-91;9,-1,-273,-239;0,1,-231,-91;11,1,-273,-227",
  },
  {
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xbc],
    poseFrame: 9,
    jointNames: JOINTS,
    joints:
      "-1,0,-126,-63;0,0,-206,76;0,0,23,-15;0,-1,-169,12;3,-1,-211,-35;4,-1,-243,-80;0,1,-169,12;6,1,-211,-35;7,1,-243,-80;0,-1,-231,-91;9,-1,-273,-239;0,1,-231,-91;11,1,-274,-227",
  },
  {
    // Mid-air jump 1 after the first.
    characterIds: IDS,
    actionStateIds: [0x18, 0x19, 0xdf],
    poseFrame: 20,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,90,375;0,0,203,13;0,-1,103,79;3,-1,58,-16;4,-1,41,-93;0,1,9,66;6,1,2,-24;7,1,21,-93;0,-1,-126,137;9,-1,-68,15;0,1,-189,131;11,1,-192,14",
  },
  {
    // Mid-air jump 2 after the first.
    characterIds: IDS,
    actionStateIds: [0xe0],
    poseFrame: 20,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,84,360;0,0,189,22;0,-1,96,84;3,-1,53,-4;4,-1,32,-76;0,1,9,72;6,1,2,-14;7,1,23,-79;0,-1,-118,139;9,-1,-68,27;0,1,-177,137;11,1,-186,28",
  },
  {
    // Mid-air jump 3 after the first.
    characterIds: IDS,
    actionStateIds: [0xe1],
    poseFrame: 20,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,78,346;0,0,176,32;0,-1,89,89;3,-1,54,6;4,-1,42,-63;0,1,8,78;6,1,5,-3;7,1,25,-66;0,-1,-107,137;9,-1,-67,33;0,1,-164,137;11,1,-172,36",
  },
  {
    // Mid-air jump 4 after the first.
    characterIds: IDS,
    actionStateIds: [0xe2],
    poseFrame: 20,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,72,331;0,0,162,42;0,-1,82,95;3,-1,51,17;4,-1,41,-46;0,1,8,84;6,1,5,8;7,1,23,-51;0,-1,-100,140;9,-1,-59,44;0,1,-151,137;11,1,-164,45",
  },
  {
    // Mid-air jump 5 after the first.
    characterIds: IDS,
    actionStateIds: [0xe3],
    poseFrame: 20,
    jointNames: JOINTS,
    joints:
      "-1,0,0,157;0,0,66,317;0,0,149,51;0,-1,79,115;3,-1,68,34;4,-1,70,-30;0,1,19,99;6,1,32,20;7,1,37,-44;0,-1,-97,125;9,-1,-67,11;0,1,-134,127;11,1,-163,18",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 20,
    jointNames: JOINTS,
    joints:
      "-1,0,0,80;0,0,2,159;0,0,193,62;0,-1,85,122;3,-1,111,92;4,-1,118,64;0,1,-83,122;6,1,-109,92;7,1,-121,64;0,-1,-7,42;9,-1,153,3;0,1,-88,41;11,1,40,9",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 1,
    jointNames: JOINTS,
    joints:
      "-1,0,-164,173;0,0,-178,333;0,0,-5,153;0,-1,-90,235;3,-1,-38,244;4,-1,6,252;0,1,-232,238;6,1,-271,222;7,1,-299,195;0,-1,-79,96;9,-1,35,10;0,1,-189,57;11,1,-78,5",
  },
];
