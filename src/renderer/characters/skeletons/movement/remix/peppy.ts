// Peppy's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x42];

export const PEPPY_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 8,
    joints:
      "0,217;23,283;50,259;83,300;104,347;-11,289;-16,303;-33,598;-30,270;-62,243;-32,196;-2,194;-3,189;-64,119;-135,164;-209,96;15,188;105,190;155,127;232,214",
  },
  {
    // Running, the other stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [13, 24],
    poseFrame: 15,
    counterOffset: 1,
    loopFrames: 24,
    joints:
      "0,217;-17,275;-54,255;-15,227;26,213;-5,278;-9,292;-37,587;18,255;49,228;93,267;83,284;-2,178;85,146;135,78;163,187;9,178;-39,98;-114,135;-144,26",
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
      "0,217;29,284;44,250;89,280;123,319;-12,289;-18,302;-40,596;-38,269;-66,238;-29,197;4,199;4,188;-53,116;-127,156;-180,70;15,189;105,191;160,131;238,213",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 3,
    joints:
      "0,217;26,278;55,253;100,287;133,329;-18,287;-23,300;-5,595;-47,270;-86,255;-72,203;-44,188;-3,186;-59,112;-129,161;-171,68;1,186;90,168;145,108;233,175",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints:
      "41,198;47,259;13,236;16,181;35,133;62,268;58,282;90,574;80,248;54,224;88,175;121,168;66,174;99,88;62,12;180,1;49,174;47,83;16,8;120,6",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [9, 26],
    poseFrame: 18,
    counterOffset: 1,
    joints:
      "0,217;41,329;70,305;115,313;159,332;31,344;31,359;106,617;25,329;-1,362;-35,353;-51,302;-38,227;-83,146;-125,72;-232,107;61,228;113,232;90,159;151,242",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 8],
    poseFrame: 1,
    counterOffset: 1,
    joints:
      "0,217;29,284;44,250;89,280;123,319;-12,289;-18,302;-40,596;-38,269;-66,238;-29,197;4,199;4,188;-53,116;-127,156;-180,70;15,189;105,191;159,131;238,213",
  },
  {
    // Crouching to jump.
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15, 0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 4,
    joints:
      "-1,117;64,132;44,106;85,64;130,33;58,155;69,163;363,205;35,153;3,140;53,115;97,87;32,96;112,56;41,10;159,2;0,83;35,9;-39,1;69,0",
  },
  {
    // First jump, forward.
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16, 0x18],
    poseFrame: 16,
    joints:
      "76,250;54,194;13,201;-1,206;1,208;56,180;56,165;-55,-109;54,194;13,202;0,207;-36,166;54,270;-37,249;22,310;-74,374;54,270;-38,257;17,321;-81,382",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 15,
    joints:
      "0,209;101,155;125,122;120,63;100,12;4,136;5,125;-47,-157;-96,144;-107,131;-53,126;-40,71;-11,236;-31,327;3,405;-111,424;-11,236;-11,329;11,410;-102,425",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 15,
    joints:
      "0,209;-15,151;-55,161;-80,171;-88,179;-11,137;-14,123;-185,-119;-15,151;-55,163;-79,170;-114,131;-23,228;-115,229;-52,283;-162,322;-23,228;-115,229;-52,283;-163,323",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 1,
    joints:
      "0,209;55,268;95,264;153,257;208,256;0,282;1,296;132,561;-44,268;-76,256;-89,262;-42,263;10,181;5,88;-1,4;57,-96;10,181;102,173;62,99;176,86",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 1,
    joints:
      "0,209;55,268;90,246;139,215;190,195;0,282;1,296;132,561;-44,268;-62,246;-85,215;-50,213;10,181;7,88;2,3;37,-108;10,181;86,128;63,46;178,34",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 1,
    joints:
      "-52,52;-77,107;-113,93;-119,64;-110,38;-89,115;-89,129;19,405;-77,107;-113,93;-119,64;-74,32;-23,57;16,139;97,114;80,231;-23,57;1,145;85,157;82,273",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 7,
    joints:
      "0,118;-46,81;-8,80;7,116;7,156;-42,57;-52,48;-326,-56;-31,63;-17,90;-62,111;-114,129;-26,159;-42,240;-54,315;-168,327;8,127;-46,190;14,249;-63,312",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 25,
    joints:
      "131,144;184,118;201,154;180,167;152,167;199,119;209,109;329,-162;184,118;202,154;179,165;162,152;111,121;21,141;-56,177;-130,87;111,121;33,72;-38,28;53,-11",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 23,
    joints:
      "0,228;-60,199;-80,167;-110,120;-149,87;-73,236;-83,229;-362,219;-58,280;-66,292;-79,309;-132,323;26,190;115,186;192,153;244,225;32,259;114,287;188,263;263,345",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 9,
    joints:
      "-69,227;-19,260;19,256;71,250;126,245;-4,260;10,260;291,151;-8,236;26,225;74,209;110,240;-55,190;27,164;100,140;212,176;-76,206;16,195;99,183;205,230",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 18,
    joints:
      "-5,226;2,169;-37,180;-78,139;-105,90;11,155;19,143;87,-149;3,165;-16,151;-26,97;6,59;-43,241;-124,273;-114,357;-225,377;-10,251;-55,323;-18,398;-100,474",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 9,
    joints:
      "0,229;-96,178;-137,185;-194,196;-249,193;0,158;-5,146;-26,-159;99,168;138,156;193,139;207,85;-46,263;-95,341;-153,341;-191,452;38,242;66,330;92,340;136,449",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 13,
    joints:
      "0,157;-35,194;-4,186;52,174;99,164;-7,228;-10,237;8,505;35,235;15,213;-12,182;13,133;37,127;44,41;26,-42;-20,-150;-34,127;-69,41;-18,15;37,-82",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 15,
    joints:
      "1,240;-26,286;11,268;45,304;63,347;-25,308;-33,320;-71,619;-4,309;22,317;70,351;101,362;29,245;112,203;120,119;238,119;29,248;86,318;167,294;192,408",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 11,
    joints:
      "-4,300;77,321;99,340;110,311;111,273;48,251;55,240;274,29;6,206;23,240;51,291;104,301;-11,343;-103,336;-188,329;-199,446;-29,307;-96,368;-155,426;-217,338",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 8,
    joints:
      "-4,155;-57,102;-80,79;-88,27;-87,-16;-33,89;-34,75;-155,-195;-9,106;-25,67;-47,12;-59,-5;-43,182;-74,268;-8,321;-101,394;7,178;26,250;90,277;35,353",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 8,
    joints:
      "-4,166;-14,89;-18,56;15,17;46,-8;15,96;28,93;270,-77;24,127;40,87;61,32;60,11;-51,167;-126,217;-87,290;-202,317;-7,194;-18,260;20,306;-42,362",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 14,
    joints:
      "-4,194;-101,131;-122,108;-151,75;-166,35;-2,121;1,109;116,-72;97,137;95,173;93,224;88,261;-36,241;0,326;32,404;116,391;53,195;73,285;88,367;185,371",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 13,
    joints:
      "-4,170;-22,98;-29,58;-28,-1;-14,-54;9,99;23,97;279,-55;24,124;10,84;-8,28;35,4;-30,214;34,280;93,339;-3,406;23,182;64,264;99,340;1,405",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints:
      "10,196;91,249;130,260;186,276;232,305;6,258;2,272;32,560;-72,239;-46,219;1,203;31,249;44,158;110,93;90,11;208,1;-16,158;-25,74;-56,12;-7,1",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb5],
    poseFrame: 4,
    joints:
      "-64,-30;-79,27;-104,0;-106,-48;-93,-91;-89,38;-100,47;-237,310;-79,27;-105,0;-106,-48;-61,-79;-55,-59;-69,-150;-84,-233;32,-255;-55,-58;-70,-150;-84,-233;32,-255",
  },
  {
    // Swung by Mario's or Luigi's back throw.
    // Thrown by another fighter.
    // Thrown by Fox's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb6, 0xba, 0xbb],
    poseFrame: 1,
    joints:
      "-52,-52;-46,7;-74,-19;-112,-56;-135,-99;-52,21;-64,29;-227,275;-46,7;-74,-19;-113,-57;-94,-109;-53,-82;-119,-146;-200,-172;-142,-275;-53,-82;-120,-146;-200,-172;-143,-275",
  },
  {
    // Caught in Fox's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb7],
    poseFrame: 1,
    joints:
      "0,217;6,276;4,235;1,176;14,122;0,290;-4,303;29,597;6,276;4,234;1,175;34,151;10,188;5,96;0,12;112,3;10,189;5,96;-1,12;112,2",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 3,
    joints:
      "52,0;69,-58;88,-94;114,-146;151,-186;28,-69;23,-82;20,-384;7,-58;-23,-84;-65,-121;-64,-124;46,28;21,117;-58,146;-6,252;77,28;117,110;152,186;256,165",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 6,
    joints:
      "0,183;16,240;-1,275;9,318;31,349;12,255;17,268;212,491;16,240;-2,276;9,318;35,296;7,154;2,61;-37,-14;55,-88;7,154;1,61;-37,-14;54,-88",
  },
  {
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xbc],
    poseFrame: 2,
    joints:
      "-53,-50;-46,9;-73,-17;-111,-53;-134,-96;-51,-63;-53,-136;-136,-380;-57,-36;-61,-34;-99,-3;-93,-17;-54,-80;-86,-167;-169,-183;-88,-270;-54,-80;-86,-167;-169,-183;-89,-270",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 47,
    joints:
      "0,217;73,128;107,114;144,97;171,95;13,167;21,178;137,436;-49,177;-87,176;-60,140;-22,175;26,69;117,80;95,12;211,3;-47,73;-101,14;-132,70;-222,2",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 3,
    joints:
      "-107,176;1,215;8,188;-8,171;-33,165;-86,237;-82,250;28,456;-178,230;-174,190;-120,208;-121,262;-63,142;0,75;59,15;175,-4;-144,157;-139,90;-171,12;-88,-3",
  },
];
