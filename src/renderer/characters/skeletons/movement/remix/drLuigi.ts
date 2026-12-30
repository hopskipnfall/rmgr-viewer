// Dr. Luigi's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x4b];

export const DR_LUIGI_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 14,
    joints:
      "-19,211;59,332;194,506;199,300;13,303;-24,287;-44,266;-57,280;42,291;62,272;102,270;153,290;-9,191;44,158;97,108;151,129;-24,185;-83,165;-155,183;-154,111",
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
      "-19,211;60,332;187,510;195,304;46,287;63,275;102,271;153,302;10,307;-29,285;-47,268;-81,297;-19,188;-75,160;-149,163;-138,120;-14,189;39,157;95,112;160,147",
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
      "-19,211;59,332;194,506;199,300;13,303;-25,287;-46,266;-62,277;42,291;62,272;102,270;153,290;-9,191;44,158;96,108;145,126;-24,185;-83,165;-154,183;-150,114",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 5,
    joints:
      "-17,174;52,300;174,482;194,277;20,267;8,238;-5,213;-15,220;24,260;36,236;70,222;106,233;1,151;-19,92;-42,23;2,12;-32,151;-33,89;-89,136;-73,63",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints:
      "2,139;33,274;131,461;151,257;-15,238;-30,203;-9,180;-13,170;24,235;26,193;63,207;131,226;14,116;60,79;56,5;107,2;-2,116;21,95;32,35;105,13",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [22, 28],
    poseFrame: 22,
    counterOffset: 1,
    joints:
      "-6,148;79,254;253,389;207,189;55,207;15,214;-20,220;-41,247;27,252;40,220;52,191;45,178;-30,123;-27,97;-89,56;-61,65;25,126;13,65;-38,14;-36,15",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 21],
    poseFrame: 3,
    counterOffset: 1,
    joints:
      "-15,200;59,321;197,489;199,285;24,294;-18,283;-23,261;-9,276;30,280;36,246;76,243;143,240;0,178;49,140;108,96;162,112;-27,175;-74,135;-144,156;-140,82",
  },
  {
    // Crouching to jump.
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15, 0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 2,
    joints:
      "-29,119;63,169;259,123;133,59;61,187;59,184;80,176;161,192;0,185;-28,178;-34,172;-69,219;5,95;47,56;56,9;139,-3;-59,96;-72,57;-54,6;5,-8",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 11,
    joints:
      "0,168;-65,301;-66,521;65,363;-11,275;19,304;47,330;33,405;-91,236;-116,198;-137,164;-219,147;-3,145;-33,91;-70,27;-65,-39;-3,145;43,131;30,65;94,19",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 24,
    joints:
      "0,168;24,38;139,-150;-56,-82;-9,71;-26,58;-42,46;-8,27;-9,71;-26,57;-43,46;-14,32;10,189;47,239;95,295;86,363;10,189;46,240;89,299;69,349",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 25,
    joints:
      "0,168;-2,38;-94,-157;82,-76;5,71;40,90;64,87;150,81;45,76;88,64;87,59;137,17;-18,189;-51,242;-88,306;-88,387;6,192;-25,245;-66,306;-62,361",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 40,
    joints:
      "74,180;33,42;-132,-104;-99,100;57,82;21,108;-12,132;-54,159;57,83;19,106;-15,128;-78,130;63,201;17,159;-35,210;-105,227;63,201;17,160;-39,207;-100,204",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 1,
    joints:
      "0,168;5,305;128,488;147,283;-9,260;-10,270;-10,278;8,349;-9,260;-10,270;-10,278;3,349;-3,145;9,84;22,11;55,-49;-3,145;22,93;-49,77;-5,29",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 3,
    joints:
      "0,168;21,301;166,467;159,260;1,257;1,231;23,201;78,194;2,258;2,230;25,201;74,194;-3,145;29,92;32,18;68,-40;-3,145;33,98;-15,42;27,-4",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 4,
    joints:
      "0,168;-83,303;-117,518;36,382;-68,267;-82,303;-95,335;-80,419;-60,253;-56,286;-53,316;-69,324;20,165;71,199;131,170;147,226;24,156;34,217;102,219;110,297",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 14,
    joints:
      "0,117;93,53;310,36;174,131;71,31;42,22;64,42;149,49;30,49;37,88;62,118;98,140;25,142;54,195;10,242;90,261;-31,137;-45,187;-78,210;-16,246",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 73,
    joints:
      "119,131;242,62;444,-26;246,-77;194,87;197,116;197,123;242,88;221,99;228,61;236,27;200,6;112,106;73,59;17,13;53,5;118,111;56,101;-17,95;-37,24",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 23,
    joints:
      "-6,160;-140,167;-353,125;-231,244;-83,207;-85,235;-88,260;-39,325;-116,157;-147,176;-176,192;-254,169;18,154;75,131;82,57;140,37;2,133;43,161;96,116;165,152",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 23,
    joints:
      "-15,172;-128,134;-272,-22;-253,136;-125,199;-148,181;-169,166;-163,94;-81,142;-97,114;-111,89;-177,45;-8,177;54,183;88,118;144,125;18,155;32,196;76,140;135,194",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 6,
    joints:
      "-10,259;10,128;122,-60;-66,9;-36,162;-33,130;-30,101;-24,16;-4,163;25,159;51,156;132,141;-2,273;50,293;124,289;142,275;17,277;77,285;149,286;174,347",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 34,
    joints:
      "-17,96;-156,77;-313,-30;-257,16;-109,29;-120,-12;-130,-48;-203,-81;-119,142;-108,168;-127,177;-192,159;9,62;32,56;57,48;110,-15;3,133;36,176;78,225;146,215",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 13,
    joints:
      "0,126;-52,258;-98,473;31,344;-31,227;12,231;51,234;105,300;-34,206;-51,182;-52,165;-25,188;19,104;55,57;102,3;127,-27;-32,104;-37,58;-46,6;-24,-24",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 15,
    joints:
      "15,101;-108,149;-312,132;-138,238;-31,145;-6,171;18,192;94,230;-93,134;-119,100;-142,70;-213,66;17,76;58,68;30,6;54,-32;7,79;-10,19;-32,-51;14,-114",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 8,
    joints:
      "0,300;-42,171;25,-22;-147,87;-57,221;-72,187;-91,152;-80,91;-44,212;-62,174;-79,141;-50,74;6,323;43,370;88,423;30,447;20,316;81,326;154,337;124,411",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 8,
    joints:
      "2,168;17,24;61,-184;-96,-51;12,70;0,28;-10,-11;1,-65;12,71;1,28;-9,-11;-18,-56;-1,191;-24,239;24,295;-19,308;-1,191;-26,241;21,298;-50,313",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 8,
    joints:
      "8,178;140,128;352,135;193,4;93,131;113,93;131,58;186,34;93,131;114,93;132,58;213,40;-12,191;-64,188;-75,261;-108,255;-12,191;-66,196;-78,267;-142,225",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 13,
    joints:
      "-11,151;34,45;84,31;8,164;76,81;109,97;142,119;225,101;-30,40;-56,58;-79,74;-154,53;-1,159;-56,186;-122,217;-156,143;-51,161;-59,220;-29,287;-53,330",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 16,
    joints:
      "48,234;58,96;-74,-80;-82,126;73,140;34,121;-2,104;-25,26;73,140;34,121;-2,104;-27,25;24,235;-12,205;-78,229;-66,233;24,235;-12,203;-77,230;-68,150",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints:
      "-1,151;9,294;55,510;148,326;52,248;97,240;136,232;201,272;-34,246;-24,205;13,214;50,239;27,127;69,81;55,10;127,0;-32,129;-37,74;-56,8;4,-6",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    // Swung by Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb5, 0xb6],
    poseFrame: 14,
    joints:
      "0,-67;-63,55;-205,223;-2,185;-25,27;-48,-10;-69,-42;-48,-123;-25,27;-48,-10;-68,-44;-134,-84;-3,-90;-9,-146;-65,-192;-30,-217;-3,-90;-3,-149;-56,-200;2,-237",
  },
  {
    // Caught in Fox's forward throw.
    // Thrown by Fox's forward throw.
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xb7, 0xbb, 0xbc],
    poseFrame: 1,
    joints:
      "0,168;-5,313;32,530;134,351;0,265;0,224;0,188;42,153;0,265;0,224;0,188;41,153;-3,145;-1,83;0,9;43,-1;-3,145;-2,83;-2,9;73,-1",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 8,
    joints:
      "60,0;89,-126;277,-230;208,-46;54,-76;76,-93;97,-107;93,-181;64,-110;72,-77;80,-48;64,-38;53,18;61,69;5,116;37,126;59,28;113,57;110,130;175,109",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 31,
    joints:
      "0,134;-33,266;-143,457;26,371;-12,232;-48,251;-80,268;-95,340;8,232;31,257;52,280;31,340;-3,111;-23,54;-50,-14;-18,-22;-3,111;14,53;38,-16;117,-10",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 7,
    joints:
      "0,-67;-25,30;-174,183;30,159;-39,27;-75,0;-108,-23;-154,-54;-10,27;-15,-15;-22,-52;-45,-84;-3,-90;-36,-132;-108,-149;-133,-175;-3,-90;42,-128;69,-197;131,-162",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 54,
    joints:
      "-4,62;77,151;222,240;148,56;88,127;132,129;169,145;202,220;7,129;1,133;3,150;-19,226;33,44;80,78;62,11;144,1;-25,45;-47,72;-22,10;37,0",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 1,
    joints:
      "-168,151;-175,280;-171,473;-68,295;-111,248;-127,234;-142,221;-184,259;-225,246;-258,240;-288,235;-309,274;-138,128;-86,98;-26,63;43,30;-202,128;-203,79;-199,8;-131,-1",
  },
];
