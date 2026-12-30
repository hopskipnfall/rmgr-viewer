// Slippy's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x43];

export const SLIPPY_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 15,
    joints:
      "0,129;-1,218;58,236;87,253;52,269;-27,252;-36,264;35,413;-27,253;-69,248;-108,206;-112,174;16,149;-60,85;-150,103;-252,64;16,149;143,162;203,92;305,86",
  },
  {
    // Running, the other stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [23, 44],
    poseFrame: 26,
    counterOffset: 1,
    loopFrames: 44,
    joints:
      "0,129;-26,249;-65,243;-93,211;-72,154;-27,250;-35,261;34,408;-3,218;58,229;88,243;105,284;16,147;95,168;155,98;255,105;16,147;-66,91;-114,147;-218,169",
  },
  {
    // Running, one stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [1, 22],
    poseFrame: 4,
    counterOffset: 1,
    loopFrames: 44,
    joints:
      "0,129;-2,217;58,227;89,242;58,264;-27,250;-35,261;36,409;-26,250;-65,244;-94,212;-98,180;16,147;-27,118;-115,147;-219,167;16,147;142,174;156,98;257,104",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 5,
    joints:
      "-14,149;12,209;-1,180;-12,158;42,148;13,213;20,225;160,303;20,195;32,171;86,148;105,144;21,121;-11,25;-40,-62;59,-85;-20,121;-22,19;-93,78;-123,-26",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints:
      "2,119;-28,182;-44,146;-26,127;5,172;3,189;10,200;140,286;47,177;49,134;109,156;121,168;31,93;107,32;103,-62;207,-71;11,93;50,58;63,-18;160,-48",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [11, 28],
    poseFrame: 13,
    counterOffset: 1,
    joints:
      "0,129;-125,127;-170,122;-193,92;-180,77;-22,175;-26,190;50,310;91,182;133,188;173,170;220,162;-44,99;-140,36;-93,-44;-190,-66;34,99;113,43;88,-33;180,-69",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 10],
    poseFrame: 2,
    counterOffset: 1,
    joints:
      "0,129;3,209;63,216;95,224;67,256;-29,239;-37,252;47,392;-36,236;-69,216;-84,177;-79,144;19,137;-11,37;-102,56;-186,-10;11,137;129,129;120,36;204,-2",
  },
  {
    // Crouching to jump.
    // Landing.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15, 0x1f, 0x20],
    poseFrame: 4,
    joints:
      "-2,129;67,142;45,113;89,67;111,75;64,171;77,180;230,121;34,166;-2,151;54,124;72,114;32,105;120,60;41,10;150,-1;3,93;42,12;-39,2;59,-2",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 8,
    joints:
      "0,144;30,204;44,163;103,140;132,192;-25,220;-26,236;73,365;-63,197;-107,180;-143,126;-146,107;12,113;101,55;152,-22;242,-23;12,113;-65,39;-155,12;-200,-70",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 28,
    joints:
      "5,134;-31,101;10,110;17,173;-36,185;-50,82;-64,75;-147,214;-37,91;0,106;4,171;5,187;8,167;36,208;115,258;43,331;8,167;55,194;126,255;58,333",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 10,
    joints:
      "0,144;-12,204;25,194;83,173;114,189;-23,220;-27,235;63,370;-15,198;6,221;51,251;68,252;11,113;-40,33;-123,4;-188,-76;11,113;94,55;139,-25;209,-91",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 21,
    joints:
      "0,144;-67,197;-135,168;-165,203;-118,242;13,224;14,240;-109,311;84,212;129,207;159,153;161,134;-27,105;-132,53;-158,-35;-254,1;27,119;99,47;172,50;273,7",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 1,
    joints:
      "0,239;-5,294;-6,304;-7,317;54,321;-10,304;-8,319;134,401;-5,294;-6,304;-7,318;-2,315;11,208;31,108;48,16;113,-71;11,208;52,123;-37,102;17,6",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 1,
    joints:
      "0,239;0,292;-3,265;32,217;88,239;-4,302;-1,318;148,387;0,292;-3,264;33,216;47,203;11,208;58,117;61,25;132,-58;11,208;72,132;12,61;66,-35",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 1,
    joints:
      "-58,57;-82,113;-122,98;-129,66;-75,37;-98,127;-98,143;29,246;-82,113;-122,98;-129,66;-116,57;-25,63;18,154;107,126;95,234;-25,63;2,160;94,173;95,280",
  },
  {
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x3b, 0xdb],
    poseFrame: 5,
    joints:
      "0,130;51,162;95,155;156,147;166,93;42,193;46,208;200,261;22,182;-19,188;-40,183;-34,176;29,110;117,62;34,20;133,-25;11,90;103,55;12,40;113,-4",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 7,
    joints:
      "0,129;-48,94;-6,92;10,133;-24,181;-46,63;-58,53;-216,80;-31,73;-16,104;-65,126;-84,132;-25,172;-42,261;-56,344;-160,358;5,143;-54,213;12,278;-55,338",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 68,
    joints:
      "119,107;157,85;123,82;75,78;87,21;186,97;199,91;324,-2;195,98;230,72;281,37;298,29;127,72;49,8;-25,-47;69,-71;129,83;27,70;-65,64;-129,-17",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 23,
    joints:
      "0,251;-61,219;-83,182;-116,131;-153,161;-81,260;-92,253;-254,287;-59,309;-68,322;-81,341;-98,342;29,217;128,213;213,176;263,240;35,278;125,309;207,283;275,357",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 23,
    joints:
      "-39,231;-115,296;-156,281;-172,283;-116,271;-37,312;-32,327;126,375;48,287;22,268;54,258;66,268;-13,228;74,228;128,157;231,183;-6,210;91,236;79,146;172,87",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 5,
    joints:
      "-5,246;-36,206;-37,181;-38,146;-95,124;0,166;14,161;58,3;20,166;34,127;53,72;73,70;-14,294;42,373;94,443;89,550;22,256;104,314;192,341;220,434",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 10,
    joints:
      "0,253;-109,188;-153,197;-217,210;-236,174;4,172;0,160;-1,-1;114,197;159,185;222,169;237,155;-40,287;-90,376;-146,381;-184,483;34,281;73,373;87,377;142,470",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 12,
    joints:
      "0,173;8,209;51,200;102,187;73,159;-1,252;-9,262;5,427;3,255;-30,230;-75,196;-75,180;42,140;35,45;22,-46;-18,-147;-40,140;-76,45;2,16;38,-76",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 15,
    joints:
      "1,265;-27,310;14,290;51,330;23,383;-28,340;-36,353;24,508;-2,336;27,345;79,382;92,395;33,271;123,224;132,132;241,129;33,273;95,350;184,324;211,429",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 4,
    joints:
      "-5,183;-59,122;-80,89;-58,29;-41,34;-29,107;-14,104;56,-44;1,134;-1,88;-3,23;-7,10;-47,210;-107,293;-101,386;-210,382;8,210;82,279;162,305;141,390",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 8,
    joints:
      "-5,171;-61,117;-87,92;-96,34;-95,52;-37,98;-37,82;-169,-14;-8,121;-25,78;-49,18;-51,3;-42,200;-76,295;-4,354;-87,423;3,197;23,277;94,306;49,377",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 8,
    joints:
      "-5,183;-17,103;-21,67;14,24;4,44;16,106;31,102;100,-45;26,145;43,102;66,41;74,29;-51,187;-134,242;-91,323;-196,350;-12,211;-24,284;17,335;-35,391",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 13,
    joints:
      "-5,216;-71,108;-91,67;-117,9;-73,-16;36,146;46,138;71,150;122,220;109,253;90,299;91,316;-49,247;-51,349;-55,443;-17,471;40,247;23,348;5,439;56,469",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 13,
    joints:
      "-5,188;-26,114;-33,69;-32,4;-4,-3;10,109;25,107;108,-35;26,142;11,98;-9,37;3,21;-28,232;43,305;109,371;22,435;19,205;64,295;104,379;13,440",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints:
      "0,129;94,190;139,181;172,175;192,222;6,198;4,211;101,340;-75,185;-65,144;-3,158;13,167;43,98;112,22;94,-67;201,-86;-31,100;-39,10;-65,-73;-49,-89",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb5],
    poseFrame: 5,
    joints:
      "-72,-43;-86,16;-127,1;-115,-44;-62,-64;-99,33;-109,45;-65,203;-86,16;-128,1;-115,-44;-98,-53;-61,-74;-48,-176;-38,-269;70,-275;-61,-74;-48,-176;-37,-268;72,-275",
  },
  {
    // Swung by Mario's or Luigi's back throw.
    // Thrown by Fox's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb6, 0xbb],
    poseFrame: 1,
    joints:
      "-58,-58;-51,3;-81,-26;-124,-67;-93,-119;-58,23;-71,32;-82,195;-51,3;-82,-26;-124,-68;-123,-87;-58,-90;-132,-161;-221,-189;-170,-285;-58,-91;-132,-161;-221,-189;-171,-287",
  },
  {
    // Caught in Fox's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb7],
    poseFrame: 1,
    joints:
      "0,239;7,299;4,254;1,189;40,175;0,320;-4,335;92,467;7,299;4,253;1,188;18,141;11,208;6,106;-1,13;103,2;11,208;5,106;-1,13;102,1",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 21,
    joints:
      "58,0;25,-59;5,-98;-21,-153;6,-156;31,-76;26,-91;127,-222;62,-59;73,-102;89,-163;107,-173;76,31;136,113;187,190;281,172;61,31;111,115;67,193;151,253",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 6,
    joints:
      "0,201;17,260;-2,299;9,345;38,312;14,281;19,296;173,350;17,260;-3,299;9,345;22,347;8,170;2,68;-41,-15;42,-86;8,170;1,68;-41,-15;42,-87",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 6,
    joints:
      "-58,-58;-46,2;-77,-26;-121,-65;-93,-118;-51,23;-62,33;-44,196;-46,2;-77,-26;-121,-65;-121,-85;-55,-90;-119,-171;-206,-203;-148,-295;-55,-90;-119,-171;-206,-203;-148,-296",
  },
  {
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xbc],
    poseFrame: 2,
    joints:
      "-59,-55;161,-47;-81,-24;-123,-64;-93,-116;-56,-70;-59,-150;-89,-313;-50,5;-67,-38;-109,-4;-152,31;-59,-88;-95,-184;-187,-202;-114,-284;-59,-88;-95,-184;-186,-202;-114,-285",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 91,
    joints:
      "-4,53;103,99;148,104;205,135;192,176;33,99;41,107;153,64;-39,78;-42,76;-33,99;-23,104;50,43;126,92;105,9;193,-6;-21,37;-3,89;-20,7;-1,-12",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 3,
    joints:
      "-118,194;2,233;9,203;-8,183;-67,199;-95,262;-90,276;10,316;-200,250;-196,206;-136,225;-129,240;-78,159;-9,84;56,18;163,-2;-150,171;-145,97;-180,11;-108,-4",
  },
];
