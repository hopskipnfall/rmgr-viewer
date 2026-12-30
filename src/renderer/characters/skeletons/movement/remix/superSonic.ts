// Super Sonic's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x3d];

export const SUPER_SONIC_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 5,
    joints:
      "0,212;89,194;160,195;116,216;75,179;52,107;156,216;168,224;199,527;153,204;103,217;62,182;53,142;80,180;84,131;23,125;31,-25;76,184;38,154;-30,147;-53,16",
  },
  {
    // Running.
    characterIds: IDS,
    actionStateIds: [0x10],
    poseFrame: 14,
    joints:
      "0,212;22,132;89,147;44,153;-4,159;-61,157;86,163;96,173;9,466;89,147;43,153;-5,159;-45,149;14,118;-33,111;-100,114;-202,9;14,118;-33,111;-99,114;-206,11",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 10,
    joints:
      "0,212;-10,121;41,166;17,200;16,219;28,236;32,179;36,192;-40,488;44,166;8,204;-3,221;-14,217;-10,105;33,82;93,50;208,147;-9,105;35,85;96,53;219,139",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints:
      "0,212;39,194;66,256;23,224;26,171;33,101;60,262;56,275;-135,513;82,251;49,218;81,171;97,165;56,184;73,139;45,77;168,-9;48,184;47,137;23,76;141,-1",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [9, 27],
    poseFrame: 21,
    counterOffset: 1,
    joints:
      "0,212;16,216;71,235;29,261;-8,250;-58,270;79,248;89,257;10,552;92,229;58,235;25,240;-5,230;5,203;-14,160;-75,188;-201,112;11,201;53,223;107,185;256,204",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 8],
    poseFrame: 4,
    counterOffset: 1,
    joints:
      "0,212;1,161;26,190;-23,206;-80,203;-144,173;49,204;56,215;62,490;81,187;86,162;133,129;132,88;-15,147;11,115;-52,88;-201,101;8,146;54,130;81,70;216,5",
  },
  {
    // Crouching to jump.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15],
    poseFrame: 6,
    joints:
      "0,212;-5,158;70,196;95,208;140,183;208,152;29,215;33,228;-126,487;-1,210;-50,228;-25,213;-9,181;11,139;59,142;44,81;173,4;-23,145;-12,115;-68,77;-42,-1",
  },
  {
    // First jump, forward.
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x16, 0x17],
    poseFrame: 26,
    joints:
      "0,212;71,296;4,281;-40,291;-73,245;-115,181;7,265;-4,256;-68,-43;4,281;-40,291;-73,244;-99,213;78,310;66,271;30,321;-119,310;79,310;70,277;25,327;-125,316",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 6,
    joints:
      "0,212;0,279;16,316;-23,301;-40,233;-59,142;23,301;16,285;37,-65;16,316;-24,301;-40,232;-54,185;3,298;72,341;29,374;-96,275;3,298;73,350;22,376;-102,277",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 20,
    joints:
      "0,212;0,279;17,307;-27,303;-44,248;-63,175;25,293;18,281;52,-23;17,307;-27,303;-44,247;-59,210;2,295;80,317;30,354;-109,296;3,295;81,324;23,357;-116,299",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 8,
    joints:
      "0,212;-15,201;46,252;21,271;-5,293;-45,323;18,264;21,277;0,582;11,252;-41,264;-69,273;-80,259;-4,186;16,143;41,81;79,-65;-21,186;-36,140;-95,153;-78,9",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 1,
    joints:
      "0,212;-21,199;14,264;5,295;-4,327;-35,386;-14,270;-17,284;-30,589;-13,264;-28,298;-44,335;-41,360;-6,186;-2,138;1,69;39,-76;-19,186;-52,151;-95,189;-93,39",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 4,
    joints:
      "0,212;-50,-18;-86,35;-83,12;-69,62;-70,136;-113,9;-125,11;-369,192;-123,9;-166,11;-207,36;-210,74;-27,-8;-6,26;59,7;66,157;-45,-21;-36,25;27,0;83,131",
  },
  {
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 4,
    joints:
      "0,212;-2,145;77,169;54,181;57,165;101,147;38,191;44,203;-28,500;6,183;-42,206;-63,217;-77,201;11,126;58,136;44,81;173,4;-23,133;-5,102;-68,77;-42,-1",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 10,
    joints:
      "0,212;34,198;31,98;6,140;30,157;98,166;23,108;24,94;-63,-198;38,138;36,120;12,87;-20,60;17,204;17,155;36,218;-23,69;17,204;9,190;-5,137;89,269",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 36,
    joints:
      "0,212;5,215;31,280;54,232;74,241;100,254;15,286;13,299;-136,566;29,278;66,239;100,237;79,236;13,202;-9,159;-41,99;11,-42;12,200;-9,157;-40,96;14,-44",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 23,
    joints:
      "0,212;0,223;-66,225;-93,183;-122,138;-163,80;-71,230;-82,224;-208,48;-65,263;-77,280;-89,296;-103,297;14,209;60,207;124,181;235,210;17,240;59,255;119,237;238,275",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 9,
    joints:
      "0,212;-68,222;-3,243;46,237;98,231;167,224;-4,254;10,254;286,384;2,232;47,217;94,202;110,207;-56,204;-13,190;47,171;193,141;-66,211;-18,206;50,197;199,182",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 18,
    joints:
      "0,212;-5,221;-6,153;-57,166;-97,126;-147,70;11,151;19,140;277,-23;-5,151;-30,132;-40,79;-31,64;-26,225;-69,242;-62,310;-170,405;-11,230;-35,267;-5,328;-45,466",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 9,
    joints:
      "0,212;0,223;-44,165;-97,175;-153,185;-227,195;0,155;-6,142;-145,-64;50,161;101,145;155,128;166,115;-19,243;-44,284;-90,285;-158,391;20,233;34,280;57,288;91,412",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 11,
    joints:
      "0,212;0,153;38,209;90,197;120,185;156,171;5,223;-5,232;-260,324;0,229;-45,199;-93,168;-97,154;23,138;13,93;8,26;29,-122;-23,138;-36,93;28,71;114,-25",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 14,
    joints:
      "0,212;0,284;-6,353;-5,324;48,303;118,278;-22,353;-30,364;116,672;-6,353;-53,335;-104,317;-130,298;16,285;64,288;22,234;97,104;15,285;63,276;4,242;-26,95",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 7,
    joints:
      "0,212;-3,235;40,164;11,119;3,63;-5,-12;26,179;35,171;296,324;-14,183;-43,227;-94,242;-121,270;-2,235;8,240;18,305;56,413;-27,244;-54,284;-58,352;-132,478",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 25,
    joints:
      "0,212;-11,296;-38,229;-11,276;-46,304;-104,344;-37,230;-38,216;-26,-89;-61,248;-45,291;-65,345;-60,388;-9,306;-56,294;-35,359;-150,438;-20,315;-33,274;-34,336;-162,385",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 17,
    joints:
      "0,212;-14,282;-69,241;-32,279;-64,324;-113,382;-56,224;-60,211;-131,-86;-63,233;-28,259;-32,314;-15,353;-16,300;-64,299;-58,349;-127,483;-13,296;-33,254;-36,322;-97,448",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 13,
    joints:
      "0,212;-4,191;-12,110;-34,61;-57,9;-86,-61;32,130;40,122;270,-71;70,157;54,196;38,237;38,253;-27,204;-28,253;-29,321;18,423;19,204;10,252;-1,319;58,422",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 13,
    joints:
      "0,212;-4,166;-18,92;-26,39;-25,-19;-21,-94;9,96;23,95;317,174;4,104;-13,53;-31,-2;-20,-16;-20,187;13,221;61,270;-3,405;4,172;25,216;56,276;-22,403",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints:
      "0,212;5,181;54,248;105,263;160,279;231,302;6,252;2,266;-188,504;-24,244;11,218;56,203;67,211;27,169;61,135;47,68;170,-17;0,169;-5,125;-32,74;8,-10",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb5],
    poseFrame: 4,
    joints:
      "0,212;-63,-30;-71,39;-102,1;-104,-45;-104,-106;-87,37;-98,46;-389,138;-71,39;-104,2;-105,-45;-92,-56;-53,-42;-61,-91;-72,-158;43,-255;-54,-42;-61,-91;-72,-158;42,-255",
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
      "0,212;-51,-51;-35,16;-70,-19;-108,-55;-155,-105;-51,20;-63,28;-362,89;-35,16;-71,-19;-108,-56;-107,-73;-46,-66;-82,-100;-146,-122;-147,-272;-46,-66;-82,-100;-146,-121;-148,-270",
  },
  {
    // Caught in Fox's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb7],
    poseFrame: 1,
    joints:
      "0,212;0,212;16,279;17,225;17,167;20,92;0,283;-4,296;-194,535;16,279;17,224;18,167;26,126;10,199;10,150;10,82;138,5;9,199;9,150;10,82;138,4",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 10,
    joints:
      "0,212;51,0;38,-68;24,-117;6,-169;-14,-238;27,-67;25,-81;-122,-348;48,-68;56,-120;64,-175;78,-185;63,13;85,55;38,104;101,237;58,13;42,59;-20,85;-27,234",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 6,
    joints:
      "0,212;0,178;27,242;6,287;15,329;31,383;12,249;17,262;-3,567;27,242;4,287;14,329;26,331;8,165;5,116;-25,55;31,-84;8,165;5,116;-25,55;29,-84",
  },
];
