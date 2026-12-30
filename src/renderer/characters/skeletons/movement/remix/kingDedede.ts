// King Dedede's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x40, 0x5a];

export const KING_DEDEDE_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 9,
    joints:
      "0,182;102,392;37,444;-44,508;-74,516;170,418;335,354;50,378;62,344;140,428;147,427;-391,538;24,308;151,224;242,165;351,251;-12,298;-81,270;-180,231;-224,98",
  },
  {
    // Running, the other stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [18, 33],
    poseFrame: 20,
    counterOffset: 1,
    loopFrames: 33,
    joints:
      "0,182;37,325;-45,352;-145,386;-175,385;150,371;321,322;85,325;125,295;207,371;207,369;-305,527;-15,234;-77,107;-182,138;-175,6;18,234;169,189;240,107;354,186",
  },
  {
    // Running, one stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [1, 17],
    poseFrame: 4,
    counterOffset: 1,
    loopFrames: 33,
    joints:
      "0,182;90,310;22,339;-61,376;-92,376;150,356;321,311;31,310;50,278;139,350;148,348;-369,530;21,219;141,146;231,84;356,143;-18,219;-69,158;-176,149;-154,15",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 10,
    joints:
      "0,182;351,276;414,326;492,388;522,393;150,313;222,240;-1,283;-95,210;-185,175;-179,199;-724,176;312,195;321,72;350,26;488,13;72,199;43,114;9,14;12,7",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 9,
    joints:
      "0,182;-37,311;-79,277;-131,235;-135,206;66,395;231,326;56,307;100,350;183,424;191,414;-339,551;-30,201;96,127;95,23;231,-6;33,199;41,114;-15,23;119,1",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [20, 27],
    poseFrame: 20,
    counterOffset: 1,
    joints:
      "0,182;-78,287;-97,264;-120,235;-132,209;73,318;231,235;39,297;86,267;181,330;186,336;-310,553;-132,213;-132,72;-235,46;-204,-43;-52,220;2,99;7,5;137,-46",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 19],
    poseFrame: 9,
    counterOffset: 1,
    joints:
      "0,182;203,280;270,243;353,197;359,167;5,316;-130,252;-155,284;-233,254;-295,325;-271,335;-79,491;159,198;167,70;195,26;333,13;-84,201;-107,111;-134,6;-242,-18",
  },
  {
    // Crouching to jump.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15],
    poseFrame: 2,
    joints:
      "0,182;129,251;-7,358;-104,417;-131,410;147,292;322,252;-9,246;15,249;120,281;136,276;-248,646;48,161;47,109;42,22;142,0;-45,158;14,78;-58,9;4,-8",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 15,
    joints:
      "0,182;43,283;129,218;184,137;194,108;-9,372;167,406;-101,259;-103,284;-50,383;-36,387;-570,357;50,174;54,99;56,-10;78,-145;-48,159;-2,59;-64,-18;-29,-151",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 12,
    joints:
      "0,182;30,262;162,232;264,188;274,167;-111,294;62,282;-216,133;-221,146;-152,233;-136,236;-658,244;46,147;106,115;146,21;252,-69;-121,60;-44,99;31,22;129,-39",
  },
  {
    // Second jump, forward.
    // Second jump, backward.
    // Mid-air jump 1 after the first.
    // Mid-air jump 2 after the first.
    // Mid-air jump 3 after the first.
    characterIds: IDS,
    actionStateIds: [0x18, 0x19, 0xdf, 0xe0, 0xe1],
    poseFrame: 20,
    joints:
      "0,182;102,272;19,393;12,449;14,437;230,315;413,318;93,279;29,294;109,369;116,361;-387,652;3,162;-68,143;-169,152;-280,-19;-2,166;-105,132;-210,104;-305,5",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 14,
    joints:
      "0,182;181,186;206,232;228,313;221,316;125,302;222,153;-72,300;-100,320;5,307;16,284;-144,674;87,110;75,38;47,-67;206,-81;-85,187;-34,113;10,34;81,68",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 4,
    joints:
      "0,182;102,229;45,371;-5,470;-30,486;162,292;256,140;33,272;24,262;110,332;106,333;-340,630;25,149;81,123;77,14;277,45;-22,179;68,120;44,16;183,30",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 1,
    joints:
      "0,182;75,364;116,433;166,517;197,519;-72,362;50,363;-181,187;-327,174;-357,160;-327,156;-436,694;88,242;149,239;224,170;338,244;-86,121;-29,72;53,2;179,-23",
  },
  {
    // Landing.
    characterIds: IDS,
    actionStateIds: [0x1f, 0x20],
    poseFrame: 1,
    joints:
      "0,182;118,265;-22,328;-125,348;-146,330;128,319;300,270;-23,259;-1,270;96,321;113,319;-332,605;49,168;49,112;44,21;154,-2;-46,164;13,85;-59,12;10,-4",
  },
  {
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x3b, 0xdb],
    poseFrame: 4,
    joints:
      "0,182;-97,254;-133,270;-178,289;-191,314;-228,229;-292,372;-133,165;-174,71;-183,120;-166,145;-758,204;13,267;97,275;212,243;289,343;-11,206;66,234;188,235;291,330",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 15,
    joints:
      "0,182;65,272;131,251;202,205;213,214;-86,160;-202,288;-129,187;-208,180;-285,126;-266,114;192,-137;47,360;31,432;91,523;-46,622;-85,302;-112,395;-77,499;-149,618",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 53,
    joints:
      "0,182;165,355;129,475;91,576;52,593;264,383;382,249;164,355;237,326;345,292;346,280;166,794;88,278;42,218;-29,135;-3,-2;88,278;42,218;-29,135;-2,-2",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 17,
    joints:
      "0,182;-162,214;-218,255;-301,230;-328,247;-210,248;-364,357;-82,151;-71,104;-93,156;-89,188;-646,48;-33,188;-14,260;95,275;8,379;21,145;42,252;139,312;68,435",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 23,
    joints:
      "0,182;-93,329;8,264;98,244;126,231;88,322;185,186;90,286;153,312;254,350;254,337;-9,818;-143,256;-95,212;-169,132;-101,68;-18,228;56,169;50,61;171,51",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 7,
    joints:
      "0,182;-113,159;-212,193;-279,190;-307,191;-200,127;-356,155;-118,182;-118,161;-172,70;-191,68;219,-195;-56,252;-35,318;-5,416;-33,549;-60,267;-102,363;-64,463;-106,593",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 26,
    joints:
      "0,182;-62,352;-111,468;-119,550;-134,578;-175,181;-335,191;-125,-5;-87,-96;-83,-203;-78,-197;-605,-94;34,278;107,299;186,364;355,391;-8,35;62,-28;153,-81;217,-155",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 1,
    joints:
      "0,182;-10,309;105,243;163,166;156,138;32,404;159,508;-10,309;-112,244;-187,160;-194,151;96,-315;1,200;28,131;-71,91;13,-80;1,200;74,121;24,27;54,-108",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 3,
    joints:
      "0,182;-167,183;-243,223;-338,273;-366,279;22,263;17,204;196,154;271,190;257,248;227,236;115,463;-118,70;-132,33;-164,-54;-255,-9;130,51;139,28;155,-79;247,-60",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 7,
    joints:
      "0,182;106,581;8,740;-55,830;-68,854;-5,513;-160,599;70,529;59,519;6,425;-37,478;140,-40;163,659;121,715;191,799;109,941;139,624;103,726;193,787;94,884",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 10,
    joints:
      "0,182;-134,90;-173,295;-153,400;-127,417;-52,209;-141,333;139,294;109,347;6,370;-40,366;162,104;-63,151;-70,252;-49,287;-62,443;123,290;120,313;181,283;131,358",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 15,
    joints:
      "0,182;-57,118;-151,271;-167,384;-151,407;-9,272;-154,331;126,423;149,413;55,435;12,450;114,141;-28,195;-90,298;-41,262;-61,435;96,402;23,374;38,326;-44,417",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 19,
    joints:
      "0,182;243,263;293,268;356,274;359,255;75,384;-87,320;-53,343;-86,308;-198,315;-209,319;125,748;174,175;89,25;105,11;105,9;-3,221;-222,203;-132,147;-257,112",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 23,
    joints:
      "0,182;-358,289;-308,269;-245,243;-236,216;-155,322;-2,255;-52,203;1,119;1,162;-72,213;467,151;-332,174;-294,125;-316,20;-250,11;-148,112;-79,105;-46,29;86,17",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 3,
    joints:
      "0,182;95,292;193,270;285,263;313,248;50,381;191,310;-92,294;28,280;142,278;130,227;453,668;60,183;92,115;53,25;190,1;-67,185;-38,126;-75,24;-29,4",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb5],
    poseFrame: 16,
    joints:
      "0,182;-121,71;-50,111;46,165;77,160;-77,140;72,236;-24,5;53,44;145,64;225,-69;91,441;-50,-27;-18,-95;28,-193;150,-259;16,-72;3,-146;-77,-219;-12,-286",
  },
  {
    // Swung by Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb6],
    poseFrame: 24,
    joints:
      "0,182;68,328;61,329;40,282;18,262;88,418;263,451;40,311;49,332;43,337;88,162;158,705;84,218;56,148;-6,58;23,-66;65,207;88,135;25,59;0,-67",
  },
  {
    // Caught in Fox's forward throw.
    // Thrown by Fox's forward throw.
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xb7, 0xbb, 0xbc],
    poseFrame: 1,
    joints:
      "0,182;-10,309;-10,309;-10,309;0,278;32,404;207,369;-10,309;-10,309;-8,309;-6,281;543,258;1,200;-2,126;-8,19;119,6;1,200;-2,126;-8,19;119,6",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 5,
    joints:
      "0,182;18,23;12,-6;-21,-2;-50,-2;129,-48;292,11;110,41;159,18;204,3;189,183;428,-302;12,133;16,207;-76,264;8,365;75,145;142,176;137,284;250,355",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 6,
    joints:
      "0,182;88,328;141,362;186,356;175,346;93,417;270,431;27,312;48,346;56,367;92,190;191,729;95,218;57,152;-3,62;25,-63;54,207;81,138;24,59;0,-67",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 16,
    joints:
      "0,182;-162,39;-96,5;-60,-74;-72,-86;-106,132;71,117;-124,31;-116,65;-119,88;-81,-88;11,452;-139,-70;-86,-123;-136,-220;-33,-299;-113,-75;-47,-102;-64,-206;65,-246",
  },
  {
    // Mid-air jump 4 after the first.
    // Mid-air jump 5 after the first.
    characterIds: IDS,
    actionStateIds: [0xe2, 0xe3],
    poseFrame: 26,
    joints:
      "0,182;92,261;13,377;-10,441;-18,433;203,304;378,341;79,270;37,273;125,342;128,338;-336,682;5,163;-67,145;-168,155;-271,-22;-3,168;-107,136;-233,140;-320,34",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 25,
    joints:
      "0,182;84,6;222,38;285,126;266,149;159,245;139,257;8,354;-31,419;47,496;110,454;491,89;-34,42;-107,37;-208,34;-344,66;-86,278;-134,250;-220,201;-297,129",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 1,
    joints:
      "0,182;74,360;119,407;135,473;152,499;-125,398;-45,379;-267,243;-336,211;-430,222;-367,189;-659,582;58,244;78,11;43,27;179,8;-173,165;-7,-46;-88,20;50,4",
  },
];
