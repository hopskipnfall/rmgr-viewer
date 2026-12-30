// Sonic's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x3b, 0x52];

export const SONIC_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 4,
    joints:
      "0,166;0,166;68,159;31,184;-8,211;-60,244;71,174;72,188;-76,388;68,156;31,181;-8,208;-14,206;10,150;53,129;117,105;258,151;-13,150;-61,143;-129,133;-274,109",
  },
  {
    // Running, the other stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [8, 14],
    poseFrame: 9,
    counterOffset: 1,
    loopFrames: 14,
    joints:
      "0,212;18,158;88,160;48,174;6,190;-48,206;85,183;97,191;-30,406;85,173;42,192;6,190;-34,191;11,142;50,114;106,74;217,174;9,148;-32,144;-84,187;-233,175",
  },
  {
    // Running, one stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [1, 7],
    poseFrame: 1,
    counterOffset: 1,
    loopFrames: 14,
    joints:
      "0,212;18,158;85,169;44,179;1,191;-53,207;85,183;96,192;-33,405;88,165;47,176;6,190;-34,191;9,146;-39,139;-70,200;-214,156;10,144;51,118;109,82;238,157",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 10,
    joints:
      "0,212;-10,121;41,166;17,200;16,219;28,236;32,179;37,192;-103,399;43,166;8,204;-3,221;-14,217;-10,105;33,82;93,50;208,147;-9,105;35,85;96,53;219,140",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints:
      "40,194;39,194;66,256;23,224;26,171;33,101;60,262;56,275;-156,407;82,251;49,218;81,171;97,165;56,184;73,139;45,77;168,-9;48,184;47,137;23,76;141,-1",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [9, 27],
    poseFrame: 21,
    counterOffset: 1,
    joints:
      "0,212;16,216;71,235;29,261;-8,250;-58,270;79,248;89,257;-51,464;92,229;58,235;25,240;-5,230;5,203;-14,160;-75,188;-201,112;11,201;53,223;107,185;256,204",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 8],
    poseFrame: 3,
    counterOffset: 1,
    joints:
      "0,212;21,160;61,185;8,197;-48,202;-113,192;77,198;85,209;-12,410;100,179;85,170;111,131;100,91;7,147;8,101;-51,136;-200,134;21,145;66,127;106,73;248,26",
  },
  {
    // Crouching to jump.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15],
    poseFrame: 6,
    joints:
      "0,212;-5,158;70,196;95,208;140,184;208,152;29,215;33,228;-160,384;-1,210;-50,228;-25,213;-9,181;11,139;59,142;44,81;173,4;-23,145;-12,115;-68,77;-42,-1",
  },
  {
    // First jump, forward.
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x16, 0x17],
    poseFrame: 26,
    joints:
      "0,192;71,296;4,281;-40,291;-73,245;-115,181;7,265;-4,256;28,8;4,281;-40,291;-73,244;-99,213;78,310;66,271;30,321;-119,310;78,310;70,277;25,327;-125,316",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 7,
    joints:
      "0,279;0,279;28,298;-8,318;-49,272;-101,210;26,279;14,271;-22,-15;28,298;-8,318;-49,272;-80,243;10,293;79,273;61,337;-72,356;10,293;84,279;57,344;-76,364",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 12,
    joints:
      "0,279;0,279;24,302;-20,309;-51,261;-89,196;28,286;18,276;61,30;24,302;-20,309;-51,260;-76,229;7,293;87,294;49,343;-100,325;7,293;90,300;43,348;-106,330",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 8,
    joints:
      "0,212;-15,201;46,252;21,271;-5,293;-45,323;18,264;21,277;-76,505;11,252;-41,264;-69,273;-80,259;-4,186;16,143;41,81;79,-65;-21,186;-36,140;-95,153;-79,9",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 1,
    joints:
      "0,212;-21,199;14,264;5,295;-5,327;-35,386;-14,270;-16,284;-109,516;-13,264;-28,298;-44,335;-41,360;-6,186;-2,138;1,69;39,-76;-19,186;-52,151;-95,189;-93,39",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 4,
    joints:
      "0,212;-50,-18;-86,34;-83,12;-69,62;-70,136;-113,9;-125,11;-363,85;-123,9;-166,11;-207,36;-210,74;-27,-8;-6,26;59,7;66,157;-45,-21;-36,25;27,0;83,131",
  },
  {
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 4,
    joints:
      "0,212;-2,145;77,170;54,181;57,165;101,147;38,191;44,203;-89,413;5,184;-42,206;-64,217;-77,200;11,126;58,136;44,81;173,4;-23,133;-5,102;-68,77;-42,-1",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 10,
    joints:
      "0,212;7,216;73,223;6,140;29,157;98,166;23,108;24,94;-117,-110;38,138;36,120;12,87;-20,60;17,204;85,202;31,200;-23,69;10,199;-2,98;-1,152;89,269",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 31,
    joints:
      "0,212;47,187;129,189;162,194;202,235;220,307;100,228;110,238;173,461;68,243;39,214;16,165;19,124;54,161;20,127;-34,85;80,-13;23,187;-25,184;-77,202;-188,151",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 23,
    joints:
      "-1,223;0,223;-66,225;-93,183;-122,138;-163,80;-71,230;-81,224;-104,68;-65,263;-77,280;-89,296;-104,297;14,209;60,207;124,181;235,210;17,240;59,255;119,236;238,275",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 9,
    joints:
      "-67,222;-68,222;-3,243;46,237;97,231;167,224;-4,254;10,254;188,428;2,232;47,217;94,202;110,207;-56,204;-13,191;47,171;193,141;-66,211;-18,206;50,197;199,182",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 18,
    joints:
      "-5,221;-5,221;-5,153;-57,166;-97,126;-147,70;11,151;19,140;262,84;-5,151;-30,132;-40,79;-30,64;-26,225;-69,242;-62,310;-170,405;-11,230;-35,267;-5,328;-45,466",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 14,
    joints:
      "0,224;0,224;-42,193;-96,195;-153,197;-229,198;8,187;11,187;166,307;42,161;74,117;109,71;118,56;-13,219;-30,252;-59,295;-104,427;21,242;40,286;22,331;66,474",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 11,
    joints:
      "0,153;0,153;38,209;90,197;120,186;156,171;5,223;-5,232;-220,224;0,229;-45,199;-93,168;-97,154;23,138;13,93;8,26;30,-122;-23,138;-36,93;29,71;114,-25",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 14,
    joints:
      "0,298;0,284;-6,353;-5,324;48,303;118,278;-22,352;-2,390;12,640;-6,353;-53,336;-104,317;-130,298;15,285;64,288;22,234;97,104;15,285;63,276;4,242;-26,95",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 7,
    joints:
      "0,212;-3,235;40,164;11,119;3,63;-5,-12;26,179;35,171;200,358;-14,183;-43,227;-94,242;-121,270;-2,235;8,240;18,306;56,413;-27,244;-54,284;-58,352;-132,478",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 26,
    joints:
      "0,212;-19,298;-78,256;-30,281;-44,323;-72,389;-77,256;-85,245;-133,1;-87,285;-51,312;-39,369;-11,402;-12,305;-58,321;-5,365;-58,494;-17,319;-48,291;-15,345;-93,453",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 17,
    joints:
      "0,212;-14,282;-69,241;-32,279;-65,324;-113,382;-56,224;-60,211;-35,-37;-63,233;-29,259;-32,314;-15,353;-16,300;-64,299;-58,349;-127,483;-13,296;-33,253;-36,322;-97,448",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 13,
    joints:
      "-4,191;-4,191;-12,110;-34,61;-58,9;-86,-61;32,129;40,122;230,-37;71,157;54,196;38,237;38,253;-27,204;-28,253;-29,321;18,423;19,204;10,252;-1,319;58,422",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 13,
    joints:
      "-4,166;-4,166;-18,92;-26,39;-25,-18;-21,-94;9,96;22,95;228,235;4,104;-13,53;-31,-2;-20,-16;-20,187;13,221;61,270;-3,405;4,172;25,215;56,276;-22,403",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints:
      "10,192;5,181;54,248;105,263;160,279;231,302;6,252;2,266;-209,398;-24,244;11,218;56,202;67,211;27,169;62,135;47,68;170,-17;0,169;-5,125;-32,74;8,-10",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb5],
    poseFrame: 4,
    joints:
      "-63,-29;-63,-30;-71,38;-102,1;-104,-45;-104,-106;-87,37;-98,46;-348,38;-71,39;-104,2;-105,-45;-92,-56;-54,-42;-61,-91;-72,-158;43,-255;-54,-42;-61,-91;-72,-158;42,-254",
  },
  {
    // Swung by Mario's or Luigi's back throw.
    // Thrown by another fighter.
    // Thrown by Fox's forward throw.
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xb6, 0xba, 0xbb, 0xbc],
    poseFrame: 1,
    joints:
      "-51,-51;-51,-51;-35,16;-70,-19;-108,-55;-155,-105;-51,20;-62,28;-310,-6;-35,16;-71,-19;-108,-56;-107,-73;-46,-66;-81,-100;-146,-122;-147,-272;-46,-66;-82,-100;-146,-121;-148,-270",
  },
  {
    // Caught in Fox's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb7],
    poseFrame: 1,
    joints:
      "0,212;0,212;16,278;17,225;17,167;20,92;0,283;-4,297;-215,429;16,278;17,224;18,167;27,126;10,199;10,150;10,82;138,5;9,199;9,150;10,82;138,4",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 10,
    joints:
      "51,0;51,0;38,-68;24,-117;6,-169;-14,-238;27,-67;25,-81;-160,-247;48,-68;56,-120;64,-175;78,-185;63,13;85,55;38,104;101,237;58,13;42,59;-20,85;-27,234",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 6,
    joints:
      "0,179;0,178;27,242;6,287;15,329;31,383;12,249;17,262;-82,492;27,242;4,287;14,329;26,331;8,165;5,116;-25,55;31,-84;8,165;5,116;-25,55;29,-84",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 6,
    joints:
      "0,212;-13,140;60,151;58,106;107,119;162,172;53,167;64,176;242,351;49,151;49,102;90,112;126,134;-10,124;33,135;0,83;129,6;-15,124;6,87;-62,83;32,6",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 3,
    joints:
      "-105,173;-105,172;-37,216;-31,181;-45,163;-67,144;-84,232;-79,245;-132,482;-123,223;-118,171;-65,188;-58,202;-81,157;-49,122;-3,72;115,-21;-119,164;-116,129;-143,66;-71,-21",
  },
];
