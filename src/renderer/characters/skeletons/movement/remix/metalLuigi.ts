// Metal Luigi's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x45];

export const METAL_LUIGI_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 14,
    joints:
      "-17,189;52,297;173,451;177,268;12,270;-22,256;-39,238;-51,250;38,260;56,243;91,241;137,259;-8,170;39,141;86,97;134,115;-22,166;-74,147;-138,163;-137,99",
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
      "-17,189;53,296;167,455;174,272;41,256;56,246;91,242;137,270;9,274;-26,255;-42,239;-72,266;-17,167;-67,143;-133,145;-123,108;-12,168;35,140;85,100;143,131",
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
      "-17,189;52,297;173,451;177,268;12,270;-22,256;-41,238;-55,248;38,260;56,243;91,241;137,259;-8,170;39,141;86,96;129,112;-22,166;-74,147;-137,163;-134,101",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 5,
    joints:
      "-15,156;46,268;156,430;173,247;18,238;7,213;-4,190;-14,196;22,232;32,211;62,198;95,208;1,135;-16,82;-38,21;2,11;-29,135;-29,79;-80,121;-65,56",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints:
      "2,124;29,244;117,412;134,229;-13,213;-27,181;-8,161;-11,151;21,210;23,173;56,185;117,202;12,104;53,70;50,4;95,2;-2,104;19,85;29,31;94,12",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [22, 28],
    poseFrame: 22,
    counterOffset: 1,
    joints:
      "-5,132;71,227;226,347;185,169;49,184;14,191;-17,196;-37,220;24,225;36,196;46,170;41,159;-27,110;-24,86;-79,50;-55,58;22,112;12,58;-34,12;-32,14",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 21],
    poseFrame: 3,
    counterOffset: 1,
    joints:
      "-14,178;53,286;176,436;177,255;21,263;-16,253;-21,234;-8,247;27,250;33,220;68,217;128,214;0,158;44,125;96,85;144,100;-24,156;-66,120;-129,139;-125,73",
  },
  {
    // Crouching to jump.
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15, 0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 2,
    joints:
      "-25,106;56,151;231,110;119,52;55,167;52,165;72,157;144,172;0,165;-25,159;-31,154;-61,196;4,85;42,50;50,8;124,-3;-52,86;-64,51;-48,5;4,-7",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 11,
    joints:
      "0,150;-58,269;-59,465;58,324;-10,246;17,272;41,295;30,362;-82,211;-103,177;-122,146;-196,131;-3,129;-30,81;-63,24;-58,-35;-3,129;39,117;27,58;84,17",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 24,
    joints:
      "0,150;21,34;124,-134;-50,-73;-8,63;-23,52;-37,41;-7,24;-8,63;-23,51;-39,41;-12,29;9,169;42,213;85,263;77,324;9,169;41,214;79,267;62,312",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 25,
    joints:
      "0,150;-2,34;-84,-140;73,-67;5,63;35,80;57,77;134,72;40,68;78,57;77,52;122,15;-16,169;-46,216;-78,273;-78,346;6,171;-22,219;-59,273;-56,322",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 40,
    joints:
      "66,161;30,38;-118,-93;-88,89;51,74;19,97;-11,117;-48,142;51,74;17,95;-13,114;-69,116;56,180;15,142;-31,188;-94,203;56,179;15,143;-35,185;-89,183",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 1,
    joints:
      "0,150;4,272;114,436;131,253;-8,232;-9,241;-9,249;7,312;-8,232;-9,241;-9,249;3,312;-3,129;8,75;20,10;49,-44;-3,129;20,83;-44,68;-5,26",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 3,
    joints:
      "0,150;19,268;148,416;142,232;1,229;1,207;20,180;70,173;2,230;2,206;22,179;66,174;-3,129;26,82;29,16;61,-36;-3,129;29,87;-13,37;24,-4",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 4,
    joints:
      "0,150;-74,270;-104,463;32,341;-60,238;-73,270;-85,299;-71,374;-54,226;-50,256;-47,283;-62,289;18,147;63,178;117,151;132,202;22,139;30,193;91,195;98,266",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 14,
    joints:
      "0,104;83,48;277,32;155,117;63,28;38,20;58,37;133,44;27,44;33,79;55,105;87,125;22,127;49,174;9,216;81,233;-28,123;-40,167;-70,188;-14,220",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 76,
    joints:
      "98,120;201,49;374,-43;196,-75;155,73;169,83;182,91;232,59;188,85;183,54;180,26;134,23;89,100;70,48;15,14;41,5;99,100;44,90;-21,83;-39,22",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 23,
    joints:
      "-6,143;-124,149;-315,112;-206,218;-74,185;-76,210;-78,232;-35,291;-103,141;-132,157;-157,172;-227,151;16,138;67,117;73,51;125,33;1,118;38,144;86,103;147,136",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 23,
    joints:
      "-13,153;-114,120;-242,-20;-226,121;-111,177;-132,162;-150,148;-146,84;-72,127;-86,102;-99,80;-158,41;-7,158;48,164;78,105;129,112;16,138;28,175;68,125;120,173",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 6,
    joints:
      "-9,232;9,115;108,-53;-58,8;-33,144;-29,116;-27,90;-21,14;-3,146;23,142;46,139;118,126;-2,243;44,262;110,258;127,245;15,247;68,254;133,256;155,310",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 34,
    joints:
      "-16,85;-139,69;-279,-27;-230,15;-97,26;-108,-10;-117,-42;-181,-72;-107,126;-96,150;-113,158;-171,142;8,55;29,50;51,42;98,-14;3,118;33,157;70,201;130,192",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 13,
    joints:
      "0,112;-46,231;-88,423;28,307;-28,203;10,206;45,209;94,268;-30,184;-46,163;-47,147;-22,168;16,93;49,51;91,3;114,-24;-28,93;-33,52;-41,5;-22,-22",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 15,
    joints:
      "14,90;-96,133;-279,118;-123,213;-28,130;-6,152;16,172;84,205;-83,119;-106,89;-127,62;-190,59;15,68;52,61;26,5;48,-28;6,71;-9,17;-29,-46;12,-102",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 8,
    joints:
      "0,268;-38,153;22,-20;-132,77;-51,198;-65,167;-81,136;-71,82;-39,189;-56,156;-71,126;-44,66;6,288;38,330;79,378;27,399;18,282;73,291;138,301;111,367",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 8,
    joints:
      "2,150;15,21;55,-165;-86,-45;11,63;0,25;-8,-9;1,-58;11,63;1,25;-8,-9;-16,-50;-1,170;-22,213;21,263;-17,275;-1,170;-23,215;18,266;-45,279",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 8,
    joints:
      "7,159;125,115;314,121;172,4;83,117;101,83;117,52;166,31;83,117;102,83;118,52;191,36;-11,171;-57,167;-67,233;-97,228;-11,171;-59,175;-70,239;-126,201",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 13,
    joints:
      "-10,135;30,40;75,28;7,147;68,72;97,86;127,106;201,90;-27,36;-50,52;-70,66;-137,47;-1,142;-50,165;-109,194;-139,127;-46,144;-52,197;-26,256;-47,295",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 16,
    joints:
      "42,209;52,85;-66,-72;-73,112;66,125;30,108;-1,93;-23,23;66,125;30,108;-1,93;-24,22;21,210;-10,183;-69,205;-59,208;22,210;-10,182;-69,205;-61,134",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints:
      "-1,135;8,263;49,455;132,291;47,222;86,214;121,208;179,243;-30,219;-22,183;12,191;44,214;24,113;62,72;49,9;113,0;-28,115;-33,66;-50,7;3,-5",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    // Swung by Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb5, 0xb6],
    poseFrame: 14,
    joints:
      "0,-60;-56,49;-183,199;-2,165;-22,24;-43,-9;-61,-38;-43,-110;-23,24;-43,-9;-61,-39;-120,-75;-3,-81;-8,-130;-58,-172;-27,-193;-3,-81;-2,-133;-50,-178;2,-211",
  },
  {
    // Caught in Fox's forward throw.
    // Thrown by Fox's forward throw.
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xb7, 0xbb, 0xbc],
    poseFrame: 1,
    joints:
      "0,150;-5,279;29,473;119,313;0,237;0,200;0,168;38,137;0,237;0,200;0,168;37,137;-3,129;-1,74;0,8;39,-1;-3,129;-2,74;-2,8;65,-1",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 8,
    joints:
      "54,0;79,-113;247,-205;186,-41;48,-68;68,-83;86,-96;83,-161;57,-98;65,-69;71,-43;57,-34;47,16;55,62;5,104;33,112;53,25;101,51;99,116;156,97",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 31,
    joints:
      "0,120;-29,238;-128,408;23,331;-10,207;-42,224;-71,239;-84,304;7,207;28,230;47,250;28,304;-3,99;-21,48;-45,-13;-16,-20;-3,99;13,47;34,-14;105,-9",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 7,
    joints:
      "0,-60;-22,27;-156,163;26,141;-35,24;-67,0;-97,-20;-138,-48;-9,24;-14,-14;-19,-47;-40,-75;-3,-81;-32,-118;-96,-133;-118,-156;-3,-81;38,-115;61,-176;117,-145",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 54,
    joints:
      "-4,56;69,135;198,214;132,50;78,113;118,115;151,130;181,196;6,116;1,118;3,134;-17,202;30,40;72,69;55,10;129,0;-22,40;-42,65;-20,8;33,0",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 1,
    joints:
      "-150,135;-156,250;-153,423;-61,263;-99,221;-114,208;-126,197;-165,231;-201,219;-230,214;-257,210;-276,245;-123,114;-77,88;-23,56;38,27;-180,115;-181,71;-178,7;-117,-1",
  },
];
