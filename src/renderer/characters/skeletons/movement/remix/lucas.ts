// Lucas's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x26, 0x4e];

export const LUCAS_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 9,
    joints:
      "21,162;76,217;245,345;232,223;70,202;48,217;28,231;2,214;51,201;24,225;0,246;22,244;9,150;58,118;117,81;149,130;-3,149;-61,144;-130,138;-161,85",
  },
  {
    // Running, the other stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [9, 16],
    poseFrame: 9,
    counterOffset: 1,
    loopFrames: 16,
    joints:
      "9,123;44,188;144,376;185,260;-1,170;6,171;12,171;40,191;68,169;68,166;68,163;96,193;-26,110;-82,126;-148,145;-177,95;17,109;71,92;135,70;168,121",
  },
  {
    // Running, one stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [1, 8],
    poseFrame: 1,
    counterOffset: 1,
    loopFrames: 16,
    joints:
      "9,115;42,180;146,365;185,250;67,163;75,157;84,151;117,161;-2,161;-6,166;-9,170;-12,211;17,103;70,87;134,68;166,106;-26,102;-80,122;-143,147;-174,94",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 13,
    joints:
      "-17,198;45,241;226,353;198,237;53,211;51,216;79,223;88,253;2,247;-39,235;-60,219;-75,229;-17,178;-74,168;-137,194;-131,135;-34,178;11,144;48,88;104,114",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints:
      "4,130;19,208;85,410;137,302;-6,191;-19,157;-8,131;21,127;35,181;59,150;80,127;120,129;-6,109;35,74;51,8;106,3;4,109;57,87;23,31;79,19",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [13, 22],
    poseFrame: 13,
    counterOffset: 1,
    joints:
      "-31,80;12,138;61,292;39,171;-43,139;-71,152;-96,163;-96,177;43,104;75,81;104,61;118,62;-69,68;-123,46;-188,22;-197,12;-15,67;-17,51;-76,18;-29,10",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 12],
    poseFrame: 6,
    counterOffset: 1,
    joints:
      "9,87;25,132;69,293;118,181;72,107;109,108;142,109;158,123;-32,131;-72,118;-107,107;-142,136;30,74;83,52;147,26;159,7;-29,73;-8,78;10,30;1,9",
  },
  {
    // Crouching to jump.
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15, 0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 2,
    joints:
      "-27,111;42,143;165,-31;58,-7;33,146;16,160;19,162;52,167;12,122;5,115;4,92;27,86;-9,90;48,77;52,8;96,3;-52,90;-13,54;-56,10;-44,2",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 9,
    joints:
      "-7,64;-1,142;-137,306;-14,301;-3,121;27,150;53,175;71,211;-2,119;22,148;42,173;58,216;-12,43;-14,-16;-16,-85;14,-133;-11,42;-18,-16;-26,-85;8,-135",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 9,
    joints:
      "-7,64;-12,157;144,245;128,107;2,132;26,87;49,49;89,29;-23,130;-2,85;15,46;52,23;7,38;34,-30;65,-110;112,-156;-8,36;15,-32;41,-114;83,-168",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 19,
    joints:
      "0,63;-4,-15;-115,-197;-149,-79;-9,10;19,-18;45,-42;73,-77;4,4;32,-24;58,-47;98,-68;-19,81;-43,134;-69,198;-109,236;-11,77;-23,133;-40,200;-69,235",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 11,
    joints:
      "0,63;18,-13;-154,-136;-140,-14;5,5;0,19;-27,-3;-43,-40;20,12;1,19;-23,7;-34,0;-23,73;-65,113;-112,163;-155,148;-14,77;-55,117;-106,163;-141,167",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 1,
    joints:
      "0,64;21,139;132,314;158,194;36,118;9,118;26,140;39,179;-7,118;-41,125;-36,145;-49,178;10,42;64,26;127,5;162,52;-16,42;11,25;45,4;58,50",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 5,
    joints:
      "0,64;19,140;160,287;163,163;35,118;42,94;79,91;118,104;-8,118;-34,95;-27,94;-17,102;11,42;66,47;102,-10;159,4;-16,42;2,54;5,-10;39,0",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 31,
    joints:
      "0,157;0,236;1,432;1,391;-54,213;-60,237;-30,252;10,269;54,214;55,229;23,242;-13,266;-33,136;-33,93;-44,33;-59,-24;33,136;33,92;39,33;63,-25",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 15,
    joints:
      "0,80;13,24;150,-13;150,70;54,26;49,22;86,29;129,20;-38,54;-62,89;-45,105;-53,112;33,102;74,129;124,164;96,114;-34,101;-69,131;-108,168;-133,118",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 71,
    joints:
      "119,121;203,91;410,43;309,-24;161,99;147,129;135,124;149,103;183,109;201,75;217,45;209,29;113,97;71,57;19,10;55,-26;116,103;58,97;-11,90;-39,38",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 23,
    joints:
      "-73,156;-122,217;-319,287;-232,328;-84,213;-72,237;-62,259;-23,270;-132,187;-142,220;-152,250;-181,284;-60,140;-3,128;31,68;89,75;-85,130;-43,162;19,133;66,166",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 14,
    joints:
      "-81,157;-7,185;195,118;88,57;-31,178;-66,191;-96,203;-106,220;-25,176;-24,208;-2,234;6,274;-99,142;-61,113;-19,77;29,75;-97,146;-59,111;-13,69;40,62",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 5,
    joints:
      "-27,225;10,157;207,75;98,28;-9,160;4,129;16,101;48,70;8,193;28,212;46,228;76,257;-26,235;10,273;70,307;82,335;-17,256;18,301;69,344;60,406",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 19,
    joints:
      "-57,74;-124,59;-317,96;-258,-8;-91,99;-110,126;-127,149;-152,146;-119,27;-137,32;-154,35;-189,36;-43,111;0,147;12,189;55,223;-43,53;-38,-2;22,-10;74,-45",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 13,
    joints:
      "-7,179;2,257;-66,459;46,409;-32,238;-65,249;-88,220;-86,175;31,231;68,225;71,212;108,202;-43,162;-31,105;-17,37;-24,-15;23,153;19,129;44,67;41,21",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 3,
    joints:
      "41,149;-24,106;-209,40;-119,114;-30,158;-51,191;-82,206;-119,191;19,78;44,71;66,65;68,42;59,162;55,215;121,235;120,294;59,162;109,186;164,146;215,182",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 8,
    joints:
      "0,281;-33,203;55,24;-61,62;-36,237;-51,205;-68,173;-61,135;-23,229;-40,193;-56,162;-46,128;5,303;39,347;82,397;31,425;19,296;77,306;145,316;131,368",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 8,
    joints:
      "2,157;14,68;81,-129;-30,-75;8,101;-3,66;-13,35;-4,16;8,101;-5,62;-16,27;-24,4;-1,179;-23,223;22,275;-33,284;-1,179;-26,226;19,278;-41,292",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 23,
    joints:
      "-2,236;9,147;-113,-28;-140,92;9,181;-21,157;-47,135;-48,103;9,181;-15,156;-37,135;-15,116;-14,255;-46,206;-111,225;-136,172;-14,255;-52,211;-87,270;-122,224",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 16,
    joints:
      "36,100;-15,41;14,-18;79,54;36,22;53,-1;86,-20;100,-62;-39,96;-33,136;-28,171;-52,208;61,115;46,62;110,88;107,47;18,128;38,180;104,172;80,230",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 7,
    joints:
      "-19,218;-39,130;-201,-8;-197,115;-28,162;-62,142;-93,124;-114,85;-28,162;-68,154;-103,147;-148,144;-37,230;-73,208;-104,266;-120,228;-37,230;-74,207;-106,263;-129,219",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints:
      "-2,125;1,204;18,416;102,326;10,184;52,184;89,185;89,227;-11,179;28,181;64,187;67,229;16,104;66,77;61,7;120,2;-27,103;-15,55;-66,9;-14,3",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb5],
    poseFrame: 12,
    joints:
      "0,-63;-33,16;-190,161;-67,172;-15,-8;-36,-43;-53,-75;-51,-105;-15,-8;-36,-44;-56,-75;-89,-98;-3,-85;-8,-137;-63,-179;-14,-205;-3,-85;-6,-141;-59,-184;-5,-215",
  },
  {
    // Swung by Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb6],
    poseFrame: 8,
    joints:
      "67,290;126,342;236,525;271,407;111,326;145,344;176,359;221,354;107,328;144,343;176,356;166,392;64,268;60,211;54,144;105,142;64,268;65,211;67,142;121,142",
  },
  {
    // Caught in Fox's forward throw.
    // Thrown by Fox's forward throw.
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xb7, 0xbb, 0xbc],
    poseFrame: 1,
    joints:
      "0,157;0,236;11,449;98,362;0,214;0,177;0,144;23,123;0,214;0,177;0,144;23,123;-3,136;-1,78;0,9;56,1;-3,136;-2,78;-2,9;56,0",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 7,
    joints:
      "57,0;62,-83;229,-202;221,-86;50,-35;68,-53;86,-69;86,-109;61,-71;66,-40;52,-17;44,-8;49,16;47,64;-6,107;43,125;56,27;107,54;111,121;167,93",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 13,
    joints:
      "63,346;63,425;-50,606;71,584;63,403;50,439;40,471;56,512;63,403;51,437;41,468;-3,464;60,325;65,268;68,199;115,199;60,325;66,267;74,199;123,199",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 8,
    joints:
      "-8,141;-30,213;-169,374;-46,371;-23,195;-54,169;-80,146;-85,115;-26,195;-33,155;-39,120;-58,123;-1,120;-22,86;-83,58;-60,27;-19,119;23,88;43,22;85,66",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 222,
    joints:
      "-23,78;34,131;211,238;188,117;26,118;-9,128;-2,127;32,138;10,113;0,116;7,108;38,115;-22,58;34,73;27,4;86,1;-32,55;-13,55;-67,12;-23,5",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 1,
    joints:
      "-158,142;-161,227;-178,421;-98,329;-104,198;-119,184;-133,173;-157,189;-211,196;-242,190;-269,186;-280,198;-129,120;-81,92;-24,59;29,37;-189,120;-190,75;-186,9;-165,-1",
  },
];
