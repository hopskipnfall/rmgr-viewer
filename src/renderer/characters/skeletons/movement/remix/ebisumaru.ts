// Ebisumaru's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x46];

export const EBISUMARU_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 5,
    joints:
      "0,0;-10,191;16,247;37,261;69,281;77,309;-6,267;-3,291;22,455;-31,247;-68,230;-97,228;-98,241;-4,167;38,128;88,80;157,127;-31,174;-67,128;-135,116;-118,37",
  },
  {
    // Running, the other stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [13, 24],
    poseFrame: 13,
    counterOffset: 1,
    loopFrames: 24,
    joints:
      "0,0;-12,188;-43,245;-43,245;-48,298;-53,340;-10,266;-3,289;31,456;15,248;37,217;70,175;100,167;-9,164;-56,130;-123,116;-78,48;-32,171;17,141;67,93;136,133",
  },
  {
    // Running, one stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [1, 12],
    poseFrame: 1,
    counterOffset: 1,
    loopFrames: 24,
    joints:
      "0,0;-12,194;8,251;8,251;31,203;39,159;-6,271;3,294;37,457;-29,253;-45,257;-57,313;-55,346;-9,171;42,143;81,87;150,131;-32,178;-64,130;-132,118;-82,55",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 5,
    joints:
      "-10,139;20,92;77,139;77,122;112,108;181,110;59,155;66,167;197,259;21,138;-13,143;-11,125;-3,114;53,68;105,46;75,7;100,-3;-11,72;-62,61;-65,10;-26,9",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints:
      "2,130;2,131;-26,188;-41,155;-21,134;-2,113;4,206;11,219;124,335;32,185;34,146;90,166;103,180;15,109;58,74;55,5;137,5;-4,109;18,89;28,33;111,14",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [17, 22],
    poseFrame: 17,
    counterOffset: 1,
    joints:
      "1,113;1,114;-40,160;-82,162;-119,165;-185,178;11,187;22,196;121,295;57,176;86,151;129,114;142,106;-39,92;-90,88;-108,32;-151,39;36,92;-6,64;-20,9;-97,1",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 16],
    poseFrame: 2,
    counterOffset: 1,
    joints:
      "-16,192;-16,193;-4,252;-43,241;-55,220;-62,204;19,260;27,272;162,371;24,233;36,206;96,202;114,207;-1,173;46,139;100,96;173,134;-27,168;-73,134;-138,158;-126,74",
  },
  {
    // Crouching to jump.
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15, 0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 4,
    joints:
      "0,157;-14,89;72,131;90,146;128,147;184,169;20,148;35,165;175,256;-50,135;-74,161;-88,166;-76,164;3,73;60,60;12,10;95,1;-55,75;-8,72;-43,12;-9,4",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 8,
    joints:
      "-4,151;-4,151;17,204;-12,212;-46,235;-96,275;27,222;43,239;87,403;18,204;-15,210;-53,230;-57,242;-4,130;85,134;86,65;168,73;-4,130;-7,78;-45,20;-47,-65",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 33,
    joints:
      "0,157;-53,165;-109,190;-108,190;-88,196;-96,205;-127,200;-149,208;-166,377;-109,193;-106,208;-87,239;-73,250;-53,143;20,176;32,109;111,135;-53,143;-16,99;-20,30;49,-20",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 24,
    joints:
      "0,158;10,162;14,117;-26,110;-82,124;-143,111;8,99;-7,80;-176,69;15,118;-23,124;-77,141;-90,150;8,184;-48,168;-61,236;-141,230;8,184;-40,217;-33,285;-113,316",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 21,
    joints:
      "0,158;-60,223;-56,143;-53,135;-60,122;-59,81;-55,123;-61,100;29,-44;-56,142;-54,147;-62,153;-73,156;-39,217;-44,277;24,279;32,361;-39,217;-6,263;27,203;68,277",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 8,
    joints:
      "0,157;0,157;-11,213;-15,224;-21,246;-12,293;-6,232;7,252;143,354;-11,213;-16,227;-17,242;-12,239;-3,136;18,81;35,14;95,-33;-3,136;13,84;-54,85;-22,10",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 8,
    joints:
      "0,157;0,157;-29,215;-58,243;-93,281;-114,343;-31,235;-25,258;99,375;-29,216;-54,247;-84,289;-91,298;-8,137;54,140;42,73;121,50;-8,137;1,80;-24,15;24,-55",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 1,
    joints:
      "0,157;-14,28;-61,55;-50,95;-29,152;-33,221;-80,65;-92,87;-51,252;-65,57;-43,90;-12,137;-8,170;4,15;32,55;78,17;153,52;2,15;22,69;91,79;94,161",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 15,
    joints:
      "0,109;0,109;59,38;33,28;73,49;138,62;33,52;54,64;222,83;-10,95;-8,133;32,175;51,184;36,124;69,171;38,218;63,238;-34,137;-41,190;-64,207;-14,241",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 26,
    joints:
      "0,157;76,129;108,172;68,170;33,188;31,230;116,194;130,214;209,364;103,182;119,157;164,125;192,107;68,106;42,54;-6,4;66,-30;69,112;50,56;-3,13;72,-28",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 23,
    joints:
      "-6,150;-6,150;-34,201;-37,227;-39,250;-15,301;-78,167;-89,160;-258,147;-85,125;-115,143;-141,158;-153,174;19,148;72,125;79,56;159,50;-1,122;38,148;88,106;159,153",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 23,
    joints:
      "-14,161;-14,161;-97,203;-119,187;-138,173;-156,123;-82,160;-87,147;-216,36;-32,118;-46,91;-60,68;-54,53;-11,169;47,174;79,114;127,181;21,142;33,181;74,128;134,177",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 5,
    joints:
      "-27,225;-27,225;-14,151;-1,120;11,92;52,39;9,160;23,159;151,51;13,203;33,222;52,238;46,252;-28,232;8,270;68,305;64,364;-16,259;19,304;71,347;50,423",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 34,
    joints:
      "-16,89;-16,90;-63,-2;-74,-40;-84,-74;-128,-122;-91,82;-103,79;-248,3;-81,169;-70,194;-98,207;-100,221;9,49;30,44;54,36;136,49;2,133;34,174;72,220;137,237",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 13,
    joints:
      "0,118;0,118;-17,186;23,189;82,194;142,227;-25,188;-31,212;-23,382;-20,155;-37,132;-38,107;-35,91;24,98;58,53;102,3;61,-60;-36,98;-41,55;-49,5;-40,-51",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 22,
    joints:
      "14,94;14,94;22,177;12,218;3,254;-35,307;-40,147;-54,152;-176,270;-73,91;-57,52;-12,13;7,8;17,94;74,106;140,121;159,172;5,56;-9,2;-69,11;-94,-52",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 8,
    joints:
      "0,282;0,281;-39,241;-53,208;-71,176;-79,115;-39,217;-33,203;-26,42;-19,226;-37,191;-62,140;-73,123;4,304;38,347;81,397;15,440;20,296;78,305;146,315;117,391",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 8,
    joints:
      "2,157;2,157;8,101;-3,62;-12,25;-13,-35;10,82;14,68;2,-98;8,101;-3,61;-18,3;-29,-14;-1,179;-22,224;22,276;-60,286;-1,179;-25,226;19,279;-65,291",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 21,
    joints:
      "40,101;40,101;8,55;-29,56;-62,57;-107,43;-3,39;-16,31;-179,76;8,54;-30,55;-84,57;-79,48;47,121;-4,95;14,160;-65,152;47,121;-8,104;21,167;-64,168",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 15,
    joints:
      "-10,142;-11,142;35,50;49,17;85,7;138,-33;-38,91;-34,87;36,147;-97,158;-93,200;-88,260;-93,288;21,156;14,212;9,279;-70,306;-38,171;-15,222;50,220;57,302",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 7,
    joints:
      "-95,142;-19,218;-28,163;-70,165;-107,167;-172,142;-31,143;-39,130;-199,76;-28,162;-70,163;-129,164;-148,173;-37,230;-72,208;-103,265;-129,200;-37,230;-74,206;-105,262;-138,189",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints:
      "0,157;-10,123;44,179;83,162;129,186;128,246;-6,199;1,222;94,347;-58,180;-52,177;-4,202;18,226;11,102;47,60;3,12;84,-5;-38,102;-2,73;-38,14;5,-1",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    // Swung by Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb5, 0xb6],
    poseFrame: 14,
    joints:
      "0,-63;0,-63;-14,-9;-36,-44;-55,-74;-64,-141;-20,10;-33,16;-106,169;-14,-8;-36,-44;-66,-94;-94,-112;-3,-85;-8,-137;-61,-180;14,-215;-3,-85;-2,-140;-53,-187;23,-223",
  },
  {
    // Caught in Fox's forward throw.
    // Thrown by Fox's forward throw.
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xb7, 0xbb, 0xbc],
    poseFrame: 1,
    joints:
      "0,157;0,157;0,213;0,213;0,213;23,231;0,233;3,257;73,412;0,214;0,214;1,214;20,211;-3,136;-1,78;0,9;82,-1;-3,136;-2,78;-2,9;82,-1",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 7,
    joints:
      "56,0;56,0;46,-22;64,-40;81,-55;94,-106;55,-71;62,-83;226,-129;64,-83;70,-51;78,-6;90,3;48,14;46,63;-7,106;70,133;57,29;108,55;112,123;185,83",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 31,
    joints:
      "0,126;0,126;-16,182;-50,200;-99,225;-133,272;-1,202;-14,222;-58,387;14,182;36,206;67,240;74,271;-3,104;-22,50;-47,-13;31,-40;-3,104;13,49;35,-15;115,-4",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 7,
    joints:
      "0,-63;0,-63;-36,-9;-70,-34;-101,-56;-149,-93;-19,10;-19,10;-97,148;9,-8;3,-48;-7,-104;0,-126;-3,-85;-34,-124;-101,-139;-69,-209;-3,-85;40,-120;64,-185;126,-128",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 24,
    joints:
      "0,157;-19,65;43,71;2,61;-38,38;-89,30;56,69;80,64;207,177;30,64;-12,69;-47,37;-52,23;-38,69;-76,25;-131,63;-179,-4;-44,66;-85,25;-142,62;-187,-10",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 1,
    joints:
      "-157,142;-158,142;-71,198;-86,185;-99,173;-135,179;-157,216;-161,227;-133,352;-244,196;-275,190;-320,182;-331,171;-121,120;-73,92;-16,59;49,38;-197,120;-198,74;-194,7;-141,3",
  },
];
