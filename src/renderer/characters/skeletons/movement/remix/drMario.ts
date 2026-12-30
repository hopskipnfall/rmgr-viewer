// Dr. Mario's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x20];

export const DR_MARIO_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 14,
    joints:
      "-19,211;28,296;154,452;172,270;-5,270;-42,255;-62,234;-74,247;25,258;44,241;84,239;134,261;-9,191;44,158;97,108;150,129;-24,185;-83,165;-154,183;-148,114",
  },
  {
    // Running, the other stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [14, 25],
    poseFrame: 14,
    counterOffset: 1,
    loopFrames: 25,
    joints:
      "-19,211;28,296;147,456;168,275;28,254;45,243;84,239;135,270;-8,274;-46,253;-65,235;-99,265;-19,188;-75,160;-149,163;-138,121;-14,189;39,157;95,112;160,147",
  },
  {
    // Running, one stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [1, 13],
    poseFrame: 1,
    counterOffset: 1,
    loopFrames: 25,
    joints:
      "-19,211;28,296;154,452;172,270;-5,270;-43,254;-64,233;-79,245;25,258;44,240;84,237;136,258;-9,191;44,158;96,108;145,126;-24,185;-83,165;-154,183;-150,114",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 5,
    joints:
      "21,98;70,178;196,326;211,146;70,149;71,130;108,115;184,143;33,148;-2,153;-1,141;-4,181;50,73;105,50;73,8;154,1;-5,76;-59,65;-62,10;-3,15",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints:
      "2,139;11,234;104,403;132,224;-16,201;-31,166;-10,143;-14,133;23,198;25,156;62,170;130,189;14,116;60,79;56,5;107,2;-2,116;21,95;32,35;105,13",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [17, 22],
    poseFrame: 17,
    counterOffset: 1,
    joints:
      "1,121;24,210;130,361;55,208;-22,174;-67,177;-107,180;-172,208;41,185;72,158;101,133;176,106;-33,98;-87,94;-107,34;-183,68;30,98;-15,68;-30,10;-108,-4",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 16],
    poseFrame: 2,
    counterOffset: 1,
    joints:
      "-17,205;28,290;156,444;172,264;2,265;-40,253;-52,231;-52,243;20,252;32,224;73,221;137,230;-4,184;47,148;104,102;155,119;-26,180;-75,143;-144,169;-138,98",
  },
  {
    // Crouching to jump.
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15, 0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 2,
    joints:
      "-29,119;32,170;210,126;109,59;39,161;36,159;58,151;139,167;-23,159;-51,152;-57,146;-91,194;5,96;47,56;56,9;139,-3;-59,96;-72,57;-54,6;5,-8",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 10,
    joints:
      "0,168;-54,254;-52,454;74,323;-2,240;29,269;56,295;43,371;-81,201;-106,163;-127,129;-209,112;-3,145;-33,91;-70,27;-65,-39;-3,145;43,131;30,65;94,18",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 24,
    joints:
      "0,168;6,80;108,-93;-68,-46;-6,108;-23,95;-39,83;-5,64;-6,108;-23,95;-40,83;-11,69;10,189;47,239;95,295;86,363;10,189;46,240;89,299;69,349",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 25,
    joints:
      "0,168;9,81;-72,-98;89,-40;-3,107;31,126;56,123;141,117;36,112;79,100;78,95;128,53;-18,189;-51,242;-88,306;-88,387;6,192;-25,245;-66,306;-62,361",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 40,
    joints:
      "74,180;54,84;-98,-46;-83,136;63,119;26,145;-6,168;-48,195;63,119;25,143;-9,164;-72,166;63,201;17,159;-35,210;-105,227;63,201;17,160;-39,207;-100,204",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 1,
    joints:
      "0,168;-10,259;104,424;135,244;-15,223;-16,233;-17,242;1,312;-15,223;-16,233;-17,242;-3,313;-3,145;9,84;22,11;55,-49;-3,145;22,93;-49,76;-5,29",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 3,
    joints:
      "0,168;1,257;135,406;143,224;-9,221;-10,196;12,165;68,158;-8,222;-8,195;14,165;64,159;-3,145;29,92;32,18;68,-40;-3,145;33,98;-15,42;27,-5",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 4,
    joints:
      "0,168;-68,257;-95,453;49,344;-56,232;-71,268;-84,300;-68,384;-48,218;-44,251;-41,282;-57,289;20,165;71,199;131,170;147,226;24,156;34,217;102,219;110,297",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 14,
    joints:
      "0,117;57,56;255,43;145,133;52,60;23,51;45,71;130,78;11,79;18,117;43,147;79,170;25,142;54,195;10,242;90,261;-31,137;-45,187;-79,210;-16,246",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 68,
    joints:
      "139,127;232,106;426,59;268,-30;187,113;154,110;124,107;121,106;207,120;240,94;272,72;285,51;133,99;86,61;27,18;62,5;135,109;73,101;0,96;-24,23",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 23,
    joints:
      "-6,160;-95,171;-289,135;-194,246;-48,199;-50,227;-52,252;-4,317;-80,149;-112,168;-140,184;-219,160;18,155;75,131;82,57;140,38;2,133;43,161;96,116;165,152",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 23,
    joints:
      "-15,172;-93,157;-226,16;-222,153;-91,199;-114,182;-135,167;-129,94;-48,143;-63,115;-77,90;-143,46;-8,177;54,183;88,118;144,125;18,155;32,196;76,140;135,193",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 6,
    joints:
      "-10,259;-5,171;93,-2;-76,45;-33,199;-29,167;-26,138;-20,53;0,200;29,196;55,193;136,178;-2,273;50,293;124,289;142,275;17,277;77,285;149,286;174,347",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 34,
    joints:
      "-17,96;-109,84;-254,-15;-216,20;-72,33;-84,-8;-93,-44;-166,-77;-83,146;-71,172;-90,181;-155,163;9,62;32,56;57,48;110,-15;3,133;36,176;78,225;146,215",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 13,
    joints:
      "0,126;-35,213;-75,409;44,306;-19,192;24,196;63,199;117,265;-21,171;-39,148;-40,130;-13,154;19,104;55,57;102,3;127,-27;-32,104;-37,58;-46,6;-24,-24",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 22,
    joints:
      "15,101;-57,162;-213,274;-67,300;3,171;-7,215;-17,254;-75,296;-58,114;-41,74;-11,48;24,-17;17,96;77,110;149,125;164,205;7,64;-9,6;-72,16;-88,-24",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 8,
    joints:
      "0,300;-35,217;23,40;-137,126;-38,253;-53,219;-72,184;-61,123;-24,244;-43,206;-60,173;-31,106;6,323;43,370;88,423;30,447;20,316;81,326;154,337;124,411",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 8,
    joints:
      "2,168;15,72;52,-118;-95,-10;8,108;-3,65;-13,26;-2,-28;8,108;-3,65;-13,26;-22,-19;-2,191;-24,239;24,295;-19,308;-1,191;-26,241;21,298;-50,313",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 8,
    joints:
      "8,178;94,142;287,145;155,19;60,149;80,110;98,76;153,52;61,149;81,111;99,76;181,58;-12,191;-64,187;-75,261;-108,255;-12,191;-66,196;-78,267;-142,225",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 14,
    joints:
      "-12,151;-11,70;51,91;-1,205;40,87;71,73;111,77;176,22;-69,102;-82,141;-94,175;-167,202;7,166;-29,217;-71,278;-128,244;-45,174;-37,236;23,276;28,339",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 7,
    joints:
      "-20,233;-41,139;-210,31;-170,209;-30,173;-74,175;-114,177;-177,119;-30,173;-74,174;-114,175;-177,118;-40,245;-77,221;-110,283;-105,284;-40,245;-79,219;-112,279;-148,208",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints:
      "-1,151;4,246;50,441;143,286;48,211;93,203;132,196;197,235;-38,209;-28,168;10,177;46,202;28,127;69,81;55,10;127,0;-32,129;-37,74;-56,8;4,-6",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    // Swung by Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb5, 0xb6],
    poseFrame: 14,
    joints:
      "0,-67;-35,17;-162,172;19,153;-16,-9;-38,-46;-59,-78;-38,-159;-16,-9;-38,-46;-58,-80;-124,-120;-3,-90;-9,-146;-65,-192;-30,-216;-3,-90;-3,-149;-56,-200;2,-237",
  },
  {
    // Caught in Fox's forward throw.
    // Thrown by Fox's forward throw.
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xb7, 0xbb, 0xbc],
    poseFrame: 1,
    joints:
      "0,168;-5,264;32,461;134,310;0,228;0,189;0,153;44,122;0,228;0,189;0,153;43,122;-3,145;-1,83;0,9;44,5;-3,145;-2,83;-2,9;72,-6",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 7,
    joints:
      "60,0;67,-88;238,-178;192,-15;53,-37;72,-55;90,-72;79,-146;65,-76;71,-42;76,-12;58,-2;53,17;50,68;-6,114;24,120;60,29;114,57;119,129;181,102",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 31,
    joints:
      "0,134;-15,224;-113,399;39,335;-11,194;-47,214;-80,230;-94,303;9,195;32,220;53,242;32,303;-3,111;-23,53;-50,-14;-18,-22;-3,111;14,53;38,-16;117,-10",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 7,
    joints:
      "0,-67;-20,11;-153,152;28,144;-30,-9;-66,-36;-99,-59;-145,-90;0,-9;-6,-51;-12,-88;-35,-120;-3,-90;-36,-132;-108,-149;-132,-175;-3,-90;42,-128;69,-197;131,-162",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 54,
    joints:
      "-5,62;47,127;180,205;124,37;68,102;113,104;149,120;182,195;-13,104;-19,108;-16,125;-39,201;33,44;80,78;61,11;144,1;-25,45;-47,72;-22,9;37,-1",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 1,
    joints:
      "-168,151;-172,242;-166,418;-66,265;-111,211;-127,197;-142,184;-185,222;-225,209;-258,203;-288,198;-309,238;-138,128;-86,98;-26,63;43,30;-202,128;-203,79;-199,8;-131,-1",
  },
];
