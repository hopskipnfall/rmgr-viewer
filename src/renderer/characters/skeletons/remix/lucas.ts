// Lucas's poses (see ../remixSkeletons.ts).
import type { RemixPoses } from "../remixSkeletons.js";

const IDS = [0x26];
const WITH_POLYGON = [0x26, 0x4e];

export const LUCAS: RemixPoses = {
  attacks: [
    {
      // Get-up attack from face down.
      characterIds: WITH_POLYGON,
      actionStateIds: [0x4f],
      frames: [21, 27],
      poseFrame: 21,
      joints:
        "-174,119;-355,85;-431,396;-268,308;-265,63;-227,63;-221,99;-244,134;-261,63;-227,39;-222,76;-214,105;-167,98;-119,66;-63,25;-7,18;-167,98;-121,63;-67,23;-10,16",
    },
    {
      // Get-up attack from face up.
      characterIds: WITH_POLYGON,
      actionStateIds: [0x50],
      frames: [21, 26],
      poseFrame: 21,
      joints:
        "-235,107;-157,107;53,117;-45,139;-179,160;-195,186;-191,221;-158,250;-179,53;-141,44;-107,35;-94,61;-256,140;-308,156;-370,177;-393,202;-257,74;-314,67;-382,61;-412,65",
    },
    {
      // Fast ledge attack.
      characterIds: WITH_POLYGON,
      actionStateIds: [0x5d],
      frames: [5, 10],
      poseFrame: 8,
      counterOffset: 1,
      joints:
        "-16,157;-84,85;-232,-70;-143,41;-96,153;-117,190;-140,219;-183,229;-24,74;-42,29;-65,5;-56,-34;-20,199;23,226;104,303;167,385;26,151;72,185;144,263;212,349",
    },
    {
      // Slow ledge attack.
      characterIds: WITH_POLYGON,
      actionStateIds: [0x5f],
      frames: [4, 9],
      poseFrame: 6,
      counterOffset: 1,
      joints:
        "-1,96;-38,116;-8,290;67,198;-72,115;-82,86;-90,60;-122,52;20,100;45,131;66,159;73,179;-32,76;-84,51;-52,50;-106,28;31,73;85,94;198,137;282,119",
    },
    {
      // Jab 1.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xbe],
      frames: [3, 5],
      poseFrame: 3,
      joints:
        "138,154;103,199;108,392;186,297;159,212;201,214;209,182;196,145;67,161;25,152;38,128;81,137;172,160;230,167;299,176;340,187;124,116;95,66;52,13;78,-6",
    },
    {
      // Jab 2.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xbf],
      frames: [3, 5],
      poseFrame: 3,
      joints:
        "191,145;141,192;143,402;223,312;169,220;169,215;204,227;228,255;142,138;141,124;170,146;179,181;231,147;281,172;340,203;402,224;175,116;130,80;74,40;50,0",
    },
    {
      // Dash attack.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc0],
      frames: [8, 25],
      poseFrame: 8,
      counterOffset: 1,
      joints:
        "-11,123;-8,202;11,411;82,331;39,178;80,175;113,191;103,231;-57,181;-79,166;-109,146;-133,172;6,93;53,60;6,12;64,1;-36,111;-66,72;-134,80;-181,43",
    },
    {
      // Forward tilt, up.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc1],
      frames: [8, 12],
      poseFrame: 8,
      joints:
        "101,104;107,182;172,385;234,279;58,160;19,157;21,161;53,176;152,160;174,166;197,171;219,220;85,83;82,46;16,51;34,12;104,83;157,61;147,16;209,16",
    },
    {
      // Forward tilt.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc3],
      frames: [8, 12],
      poseFrame: 8,
      joints:
        "102,104;132,176;187,380;231,275;74,175;46,168;22,163;22,176;173,136;214,127;251,120;263,165;68,90;38,52;-27,55;-39,19;122,77;172,61;197,12;252,15",
    },
    {
      // Forward tilt, down.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc5],
      frames: [8, 12],
      poseFrame: 8,
      joints:
        "102,103;153,161;305,310;299,192;98,179;63,172;38,168;38,178;180,111;212,84;241,60;253,105;67,94;37,54;-29,55;-41,20;119,74;170,62;195,12;250,15",
    },
    {
      // Up tilt.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc7],
      frames: [6, 13],
      poseFrame: 9,
      joints:
        "-5,371;-3,295;-90,185;-74,306;-57,315;-97,305;-129,288;-157,273;50,318;78,287;103,260;125,240;-26,380;-66,416;-10,446;-24,503;14,402;1,459;12,522;24,621",
    },
    {
      // Down tilt.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc9],
      frames: [5, 10],
      poseFrame: 6,
      joints:
        "120,81;103,157;107,363;162,264;65,123;42,97;17,84;-6,100;151,148;187,162;220,179;236,218;87,59;77,72;63,4;54,3;150,59;203,48;292,25;397,-12",
    },
    {
      // Forward smash.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xcc],
      frames: [13, 16],
      poseFrame: 15,
      joints:
        "75,108;97,182;122,393;203,300;50,179;91,168;126,158;166,158;131,144;164,148;193,151;220,169;69,86;126,77;134,8;182,24;60,91;39,43;-28,50;-59,1",
    },
    {
      // Up smash.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xcf],
      frames: [19, 30],
      poseFrame: 23,
      joints:
        "-32,172;-31,246;-88,346;-45,387;20,218;46,250;68,276;77,293;-82,231;-102,260;-119,286;-132,329;-14,151;11,99;8,30;47,-15;-57,150;-61,92;-79,29;-87,-15",
    },
    {
      // Down smash.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd0],
      frames: [21, 42],
      poseFrame: 21,
      joints:
        "-85,103;-101,180;-24,360;-12,242;-67,165;-27,176;-9,163;-15,161;-56,170;-15,160;11,169;10,209;-49,94;-4,57;49,13;107,25;-111,73;-163,75;-160,9;-202,-4",
    },
    {
      // Neutral air.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd1],
      frames: [4, 24],
      poseFrame: 21,
      joints:
        "19,110;25,187;2,358;33,347;73,158;95,172;114,184;122,205;-26,173;-60,195;-90,216;-108,229;48,87;78,51;113,10;167,0;-17,92;-55,48;-84,-5;-130,-44",
    },
    {
      // Forward air.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd2],
      frames: [8, 17],
      poseFrame: 9,
      joints:
        "52,115;21,183;41,356;91,243;60,162;50,129;14,121;-25,144;0,166;8,187;-18,191;-62,184;90,128;167,136;275,147;412,201;49,79;47,21;56,35;50,-6",
    },
    {
      // Back air.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd3],
      frames: [12, 18],
      poseFrame: 17,
      joints:
        "-6,108;59,148;165,67;50,50;71,98;82,67;110,44;149,30;10,175;-21,201;-34,235;-13,269;5,80;-40,99;-73,135;-98,115;-46,108;-95,79;-190,47;-306,-70",
    },
    {
      // Up air.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd4],
      frames: [9, 16],
      poseFrame: 10,
      joints:
        "0,173;-24,253;-32,356;-20,396;-8,265;-45,310;-95,344;-152,398;-50,207;-14,206;11,185;34,155;34,152;54,126;17,68;11,24;-32,152;-74,126;-37,68;-53,20",
    },
    {
      // Down air.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd5],
      frames: [6, 28],
      poseFrame: 25,
      joints:
        "11,82;-14,156;-72,261;-52,141;43,151;74,178;74,193;37,210;-57,119;-91,139;-123,156;-145,189;27,47;-2,-4;27,-63;32,-118;-21,79;-45,38;10,57;5,31",
    },
    {
      // Jab 3.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xdc],
      frames: [8, 10],
      poseFrame: 8,
      joints:
        "264,158;227,224;227,436;318,354;200,175;167,151;145,130;149,148;275,235;287,231;306,229;328,267;260,119;214,83;158,43;120,12;299,169;348,191;405,213;492,285",
    },
  ],
  actions: [
    {
      // Hanging from the ledge: catching it and waiting.
      characterIds: WITH_POLYGON,
      actionStateIds: [0x54, 0x55],
      poseFrame: 30,
      joints:
        "3,157;4,232;-143,378;-22,387;-10,218;13,252;32,283;31,317;17,209;36,244;53,275;63,294;-9,138;-8,81;-9,15;35,-23;8,132;9,74;8,5;49,-29",
    },
    {
      // Grab, while the grab box is out.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xa6],
      frames: [16, 27],
      poseFrame: 23,
      joints:
        "39,132;130,177;170,386;243,287;69,193;32,215;-2,218;-13,198;157,136;199,138;235,137;271,136;60,106;101,76;118,10;166,0;31,107;-2,61;-61,30;-11,-7",
    },
    {
      // Holding a grabbed fighter.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xa7, 0xa8],
      poseFrame: 9,
      joints:
        "9,146;17,224;45,434;101,336;45,201;85,203;121,207;156,234;-20,202;18,203;51,204;78,204;28,125;53,73;72,6;130,-2;-15,124;-40,73;-60,7;-10,-2",
    },
    {
      // Forward throw, the whole of it.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xa9],
      poseFrame: 29,
      joints:
        "-2,123;33,193;179,320;171,197;57,175;76,138;93,105;134,100;-7,172;10,138;25,107;43,73;31,104;76,60;50,2;94,-5;-32,99;-29,65;-58,4;-19,-2",
    },
    {
      // Back throw, the whole of it.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xaa],
      poseFrame: 16,
      joints:
        "-4,98;-3,177;26,378;39,269;48,155;79,146;95,171;101,216;-54,154;-72,145;-68,177;-68,217;30,78;75,45;99,8;109,-2;-36,75;-73,43;-106,6;-117,-2",
    },
    {
      // Being held by another fighter.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xab, 0xac],
      poseFrame: 4,
      joints:
        "0,158;-13,234;-70,435;17,388;25,213;-2,212;1,180;34,153;-44,212;-73,206;-50,198;-74,201;22,136;60,93;53,24;112,18;-21,135;-10,87;-58,39;-17,18",
    },
    {
      // PK Fire, from the frame it appears through the follow-through.
      characterIds: IDS,
      actionStateIds: [0xe2],
      frames: [21, 40],
      poseFrame: 24,
      joints:
        "49,112;81,184;127,392;199,292;60,167;102,157;137,147;178,166;83,160;122,152;151,147;171,167;67,91;120,71;113,2;170,-6;24,91;9,35;-59,42;-20,-8",
    },
    {
      // PK Fire, from the frame it appears through the follow-through.
      characterIds: IDS,
      actionStateIds: [0xe3],
      frames: [21, 40],
      poseFrame: 24,
      joints:
        "-26,38;8,109;61,316;129,213;-14,93;26,82;62,70;103,88;11,84;49,74;78,69;98,88;-10,17;47,21;101,-16;129,33;-51,17;-3,25;36,-30;93,-4",
    },
    {
      // PK Thunder, steering the bolt.
      characterIds: IDS,
      actionStateIds: [0xe4],
      poseFrame: 12,
      joints:
        "-6,111;-4,184;6,365;13,246;49,165;85,144;106,153;91,186;-57,162;-88,157;-106,159;-100,191;27,91;71,64;66,7;120,0;-39,89;-74,68;-77,1;-126,-3",
    },
    {
      // PK Thunder, steering the bolt.
      characterIds: IDS,
      actionStateIds: [0xe5],
      poseFrame: 30,
      joints:
        "-6,208;-7,287;-4,459;-10,446;47,265;33,276;6,288;-6,326;-60,264;-48,276;-26,285;-15,322;28,190;37,140;45,71;49,27;-38,189;-48,137;-59,71;-66,17",
    },
    {
      // PK Thunder launching Lucas, unturned.
      characterIds: IDS,
      actionStateIds: [0xe7, 0xec],
      frames: [1, 27],
      poseFrame: 7,
      counterOffset: 1,
      joints:
        "0,157;79,158;196,212;227,175;56,208;98,214;135,218;174,204;56,107;95,88;129,73;171,82;-22,190;-80,194;-149,202;-195,201;-22,127;-80,122;-149,119;-195,88",
    },
    {
      // PK Thunder, steering the bolt.
      characterIds: IDS,
      actionStateIds: [0xe8],
      poseFrame: 12,
      joints:
        "-6,63;-4,136;4,327;12,211;49,117;85,96;106,105;90,138;-57,114;-88,109;-106,111;-100,143;27,43;71,16;65,-42;119,-49;-39,41;-74,20;-70,-48;-111,-55",
    },
    {
      // PK Thunder, steering the bolt.
      characterIds: IDS,
      actionStateIds: [0xe9],
      poseFrame: 30,
      joints:
        "-6,73;-7,152;-4,324;-10,311;47,130;33,141;6,152;-6,190;-60,129;-48,141;-26,150;-15,186;28,55;37,4;45,-64;49,-108;-38,54;-48,1;-59,-64;-66,-119",
    },
    {
      // PSI Magnet, up.
      characterIds: IDS,
      actionStateIds: [0xed],
      poseFrame: 8,
      joints:
        "0,115;-26,177;0,348;21,228;3,138;-31,119;-67,118;-102,145;-40,181;-11,176;-23,147;-59,133;33,94;53,64;90,5;109,5;-34,94;-68,72;-79,4;-112,-3",
    },
    {
      // PSI Magnet, up.
      characterIds: IDS,
      actionStateIds: [0xee, 0xef],
      poseFrame: 30,
      joints:
        "22,120;25,199;47,411;126,319;75,173;117,173;155,174;148,219;-27,180;-48,143;-73,136;-84,172;51,99;100,74;87,6;145,-4;-11,99;-39,58;-69,7;-102,-1",
    },
    {
      // PSI Magnet, up.
      characterIds: IDS,
      actionStateIds: [0xf1],
      poseFrame: 8,
      joints:
        "3,110;-23,171;-2,338;13,217;-1,129;-38,112;-72,114;-105,144;-31,178;3,172;-5,145;-36,134;36,88;55,60;88,-2;136,-27;-30,88;-65,67;-69,-2;-72,-30",
    },
    {
      // PSI Magnet, up.
      characterIds: IDS,
      actionStateIds: [0xf2, 0xf3],
      poseFrame: 30,
      joints:
        "22,118;25,197;47,409;126,317;75,171;117,171;155,172;148,216;-27,178;-48,141;-73,134;-84,170;51,96;79,84;88,15;127,-24;-11,96;-40,77;-74,24;-89,-22",
    },
  ],
};
