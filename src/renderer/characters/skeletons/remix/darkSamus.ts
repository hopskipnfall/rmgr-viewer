// Dark Samus's poses (see ../remixSkeletons.ts).
import type { RemixPoses } from "../remixSkeletons.js";

const IDS = [0x22];
const WITH_POLYGON = [0x22, 0x57];

export const DARK_SAMUS: RemixPoses = {
  attacks: [
    {
      // Get-up attack from face down.
      characterIds: WITH_POLYGON,
      actionStateIds: [0x4f],
      frames: [21, 25],
      poseFrame: 22,
      joints:
        "-112,326;-50,265;-50,265;-5,152;33,54;35,29;-49,225;-7,281;-52,264;-52,264;7,157;98,-18;-176,369;-48,274;-215,207;-201,105;-177,368;-327,427;-503,499;-503,397",
    },
    {
      // Get-up attack from face up.
      characterIds: WITH_POLYGON,
      actionStateIds: [0x50],
      frames: [19, 20],
      poseFrame: 20,
      joints:
        "-12,153;-92,63;-92,63;-97,149;-100,55;-102,27;-17,38;12,38;80,66;80,66;68,178;109,-8;6,228;166,218;356,216;436,281;6,230;-155,235;-345,243;-431,188",
    },
    {
      // Fast ledge attack.
      characterIds: WITH_POLYGON,
      actionStateIds: [0x5d],
      frames: [6, 11],
      poseFrame: 7,
      counterOffset: 1,
      joints:
        "29,148;-69,75;-69,75;-76,-12;-111,-92;-113,-104;-27,151;-73,181;7,243;7,243;100,172;80,139;54,106;17,79;171,-10;215,-58;69,171;213,182;383,193;486,182",
    },
    {
      // Slow ledge attack.
      characterIds: WITH_POLYGON,
      actionStateIds: [0x5f],
      frames: [14, 18],
      poseFrame: 16,
      counterOffset: 1,
      joints:
        "20,264;129,310;129,310;244,308;344,307;373,298;78,380;11,400;-20,400;-20,400;-141,400;-69,250;-11,190;25,34;-162,61;-225,-21;-44,215;115,196;43,23;146,14",
    },
    {
      // Jab 1.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xbe],
      frames: [5, 6],
      poseFrame: 5,
      joints:
        "195,332;325,355;325,355;447,346;553,338;575,328;253,377;243,421;154,398;154,398;62,326;155,152;202,256;355,211;311,27;410,4;162,256;85,131;-96,74;-49,7",
    },
    {
      // Jab 2.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xbf],
      frames: [8, 12],
      poseFrame: 11,
      joints:
        "232,269;240,353;240,353;122,383;54,358;25,350;333,336;299,366;371,302;371,302;452,211;630,192;249,193;399,242;332,64;418,10;195,193;120,70;-68,94;-12,27",
    },
    {
      // Dash attack.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc0],
      frames: [7, 26],
      poseFrame: 11,
      counterOffset: 1,
      joints:
        "0,290;34,400;34,400;-36,449;-125,421;-153,411;104,339;76,375;108,282;108,282;76,175;45,328;-71,258;78,201;-112,197;-73,104;-71,258;-222,204;-401,141;-436,45",
    },
    {
      // Forward tilt, up.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc1],
      frames: [7, 10],
      poseFrame: 9,
      joints:
        "28,400;2,357;2,357;-21,295;62,313;92,317;-12,456;-67,424;-43,512;-43,512;-12,542;142,532;69,351;109,205;50,26;138,6;85,415;176,457;283,505;377,513",
    },
    {
      // Forward tilt, mid-up.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc2],
      frames: [7, 10],
      poseFrame: 9,
      joints:
        "19,400;-29,381;-29,381;-6,287;40,350;66,364;-29,476;-85,446;-46,520;-46,520;-26,527;142,538;51,341;93,201;55,21;128,-7;78,401;176,420;290,441;383,442",
    },
    {
      // Forward tilt.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc3],
      frames: [7, 10],
      poseFrame: 9,
      joints:
        "21,400;-29,395;-29,395;-36,292;33,345;63,351;-14,487;-74,464;-24,528;-24,528;-4,524;163,514;43,334;76,198;38,21;105,-8;79,388;188,371;267,344;367,342",
    },
    {
      // Forward tilt, mid-down.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc4],
      frames: [7, 10],
      poseFrame: 9,
      joints:
        "32,400;-22,424;-22,424;-8,314;49,384;77,396;-5,506;-62,477;-9,527;-9,527;10,488;166,511;40,327;65,198;51,27;87,4;86,372;182,335;293,289;384,275",
    },
    {
      // Forward tilt, down.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc5],
      frames: [7, 10],
      poseFrame: 9,
      joints:
        "57,400;21,442;21,442;-25,340;66,363;96,357;41,515;-22,491;28,524;28,524;61,473;220,490;51,324;57,191;31,28;73,-9;105,358;181,279;269,185;363,166",
    },
    {
      // Up tilt.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc7],
      frames: [9, 30],
      poseFrame: 21,
      joints:
        "-3,530;-44,285;-44,285;-23,369;17,444;38,452;-93,314;-39,276;-65,349;-65,349;4,448;-178,497;80,394;72,235;60,46;66,1;52,453;17,611;-24,797;-124,807",
    },
    {
      // Down tilt.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xc9],
      frames: [11, 15],
      poseFrame: 11,
      joints:
        "56,209;82,295;82,295;6,347;-84,325;-92,311;180,285;124,282;259,239;259,239;336,148;461,0;134,102;256,191;172,20;273,4;116,103;13,32;-151,89;-191,-1",
    },
    {
      // Forward smash, up.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xca],
      frames: [11, 14],
      poseFrame: 14,
      joints:
        "193,323;141,430;141,430;73,383;156,318;165,290;242,426;181,442;305,382;305,382;413,441;576,550;176,247;329,209;312,19;409,-7;176,247;33,175;-138,91;-198,7",
    },
    {
      // Forward smash, mid-up.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xcb],
      frames: [11, 14],
      poseFrame: 14,
      joints:
        "188,294;136,401;136,401;54,360;131,287;137,259;237,397;176,413;301,353;301,353;420,380;608,435;171,218;329,208;309,18;407,-6;171,218;27,149;-150,78;-205,-9",
    },
    {
      // Forward smash.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xcc],
      frames: [11, 14],
      poseFrame: 14,
      joints:
        "188,254;136,361;136,361;19,368;81,283;86,259;237,357;176,373;301,313;301,313;423,320;618,345;171,178;328,206;308,17;406,-8;171,178;31,105;-158,79;-208,-11",
    },
    {
      // Forward smash, mid-down.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xcd],
      frames: [11, 14],
      poseFrame: 14,
      joints:
        "188,254;156,360;156,360;45,365;112,285;116,259;255,344;195,366;310,291;310,291;427,258;619,217;171,178;328,206;308,17;406,-8;171,178;31,105;-158,79;-208,-11",
    },
    {
      // Forward smash, down.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xce],
      frames: [11, 14],
      poseFrame: 14,
      joints:
        "188,254;172,365;172,365;66,379;128,296;130,270;267,337;209,365;312,275;312,275;414,211;585,118;171,178;328,206;308,17;406,-8;171,178;31,105;-158,79;-208,-11",
    },
    {
      // Up smash.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xcf],
      frames: [15, 23],
      poseFrame: 21,
      joints:
        "0,444;96,473;96,473;28,418;110,358;127,343;29,495;4,461;-55,451;-55,451;-96,566;-201,842;83,303;219,224;224,51;291,-17;22,296;-18,151;-146,47;-102,-14",
    },
    {
      // Down smash.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd0],
      frames: [26, 34],
      poseFrame: 26,
      joints:
        "0,444;32,272;32,272;-85,237;-61,162;-41,154;129,271;62,288;176,245;176,245;233,220;323,141;66,108;191,193;254,14;351,6;42,112;-5,29;-153,84;-220,9",
    },
    {
      // Neutral air.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd1],
      frames: [4, 31],
      poseFrame: 30,
      joints:
        "0,444;27,407;27,407;84,300;177,342;202,337;-6,433;-47,393;-72,392;-72,392;-96,281;-114,366;-11,258;148,250;57,89;88,-5;-22,238;-7,149;-103,103;-115,0",
    },
    {
      // Forward air.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd2],
      frames: [9, 10],
      poseFrame: 9,
      joints:
        "0,444;-78,416;-78,416;-137,313;-212,389;-235,399;14,456;-46,422;108,422;108,422;228,410;425,399;-36,282;-72,143;-132,-1;-100,-99;27,260;66,147;-57,146;-92,48",
    },
    {
      // Back air.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd3],
      frames: [8, 19],
      poseFrame: 9,
      joints:
        "0,444;9,323;9,323;-110,313;-126,277;-136,267;7,328;-22,348;-65,316;-65,316;15,237;100,390;-86,163;60,97;46,20;105,-60;-134,194;-293,170;-484,165;-518,79",
    },
    {
      // Up air.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd4],
      frames: [7, 20],
      poseFrame: 10,
      joints:
        "-46,209;-166,174;-166,174;-109,231;-21,185;8,178;-97,99;-125,130;-11,85;-11,85;50,93;-111,176;-27,286;55,425;150,590;191,663;24,257;96,358;152,469;190,551",
    },
    {
      // Down air.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd5],
      frames: [5, 13],
      poseFrame: 8,
      joints:
        "0,228;-94,248;-94,248;-52,350;-74,386;-62,400;-76,160;-64,199;8,114;8,114;-2,-8;-11,-205;5,298;1,322;73,429;129,499;61,262;100,280;198,441;225,468",
    },
    {
      // Neutral air landing.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xd6],
      frames: [1, 2],
      poseFrame: 1,
      joints:
        "0,265;71,339;71,339;148,254;245,220;267,213;-7,376;-47,339;-96,338;-96,338;-205,286;-380,200;29,194;168,143;122,12;196,-9;-28,192;24,59;-162,47;-233,-12",
    },
  ],
  actions: [
    {
      // Hanging from the ledge: catching it and waiting.
      characterIds: WITH_POLYGON,
      actionStateIds: [0x54, 0x55],
      poseFrame: 30,
      joints:
        "0,397;20,526;20,526;37,647;51,752;77,757;0,489;-62,498;-65,420;-65,420;-96,303;81,342;0,362;-2,212;-111,66;-82,-32;-30,324;14,170;-46,-7;8,-95",
    },
    {
      // Grab, while the grab box is out.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xa6],
      frames: [21, 39],
      poseFrame: 24,
      joints:
        "63,266;30,380;30,380;-62,315;-86,221;-96,193;122,376;53,389;162,327;162,327;247,244;443,232;47,190;196,129;43,26;141,-4;47,190;58,41;-129,32;-121,11",
    },
    {
      // Holding a grabbed fighter.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xa7, 0xa8],
      poseFrame: 11,
      joints:
        "63,266;29,380;29,380;-62,315;-86,221;-99,197;122,376;53,389;162,327;162,327;248,244;443,236;46,190;198,136;52,19;152,-3;46,190;62,43;-124,35;-112,14",
    },
    {
      // Forward throw, the whole of it.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xa9],
      poseFrame: 15,
      joints:
        "80,405;-7,494;-7,494;-83,399;-55,404;-65,397;81,525;12,512;136,494;136,494;248,449;428,374;64,329;157,198;80,25;180,5;64,329;-17,191;-115,29;-38,2",
    },
    {
      // Back throw, the whole of it.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xaa],
      poseFrame: 15,
      joints:
        "-70,405;23,460;23,460;50,363;110,307;123,282;-48,521;-7,474;-148,512;-148,512;-219,414;-335,257;-87,329;25,214;81,35;180,16;-87,329;-45,194;-115,21;-38,6",
    },
    {
      // Being held by another fighter.
      characterIds: WITH_POLYGON,
      actionStateIds: [0xab, 0xac],
      poseFrame: 4,
      joints:
        "0,412;-48,499;-48,499;-90,436;2,410;14,393;-28,533;-84,491;-48,499;-48,499;-125,407;-171,219;-33,342;-45,183;-227,125;-198,26;-33,342;-10,183;-110,21;-12,-4",
    },
    {
      // Charge Shot, charging.
      characterIds: IDS,
      actionStateIds: [0xdf],
      poseFrame: 30,
      joints:
        "0,400;-116,440;-113,438;-215,372;-206,325;-217,317;-39,440;-109,432;-18,388;-20,387;15,271;209,277;-65,250;86,195;126,11;227,-8;-100,250;-96,119;-244,22;-171,-3",
    },
    {
      // Charge Shot, firing: the shot leaves on the first frame.
      characterIds: IDS,
      actionStateIds: [0xe0],
      frames: [1, 20],
      poseFrame: 4,
      counterOffset: 1,
      joints:
        "0,400;-242,386;-241,384;-267,269;-240,210;-239,204;-204,413;-251,363;-172,361;-174,359;-54,368;16,552;-115,242;31,177;122,11;217,-6;-150,242;-155,137;-282,34;-217,-11",
    },
    {
      // Charge Shot, firing: the shot leaves on the first frame.
      characterIds: IDS,
      actionStateIds: [0xe2],
      frames: [1, 20],
      poseFrame: 4,
      counterOffset: 1,
      joints:
        "0,400;-242,395;-241,393;-267,278;-241,220;-240,214;-204,422;-252,372;-172,370;-174,368;-54,376;17,560;-115,251;11,160;56,-15;132,-70;-150,251;-73,111;-236,70;-212,-30",
    },
    {
      // Screw Attack.
      characterIds: IDS,
      actionStateIds: [0xe3],
      frames: [5, 34],
      poseFrame: 20,
      joints:
        "54,187;40,93;40,93;-47,179;-58,175;-57,192;9,69;79,66;40,93;40,93;-78,118;-85,114;56,265;-16,121;-1,311;-104,297;56,265;-15,120;-8,311;-110,294",
    },
    {
      // Screw Attack.
      characterIds: IDS,
      actionStateIds: [0xe4],
      frames: [5, 32],
      poseFrame: 20,
      joints:
        "43,203;-27,140;-27,140;-39,262;-50,265;-44,282;-67,141;-15,94;-27,140;-27,140;-103,235;-111,236;94,261;-53,197;80,333;-17,368;94,261;-53,196;75,337;-23,368",
    },
    {
      // Boost ball.
      characterIds: IDS,
      actionStateIds: [0xe5],
      frames: [11, 37],
      poseFrame: 11,
      joints:
        "0,0;9,182;9,182;-74,94;28,116;56,104;43,202;-26,214;9,182;9,182;-78,98;63,82;-17,-76;110,5;-49,31;48,3;-17,-76;83,45;-107,48;-16,-1",
    },
    {
      // Boost ball.
      characterIds: IDS,
      actionStateIds: [0xe6, 0xe8],
      frames: [11, 37],
      poseFrame: 11,
      joints:
        "0,0;9,182;9,182;26,64;64,126;76,125;43,202;-26,214;9,182;9,182;-26,72;140,42;-17,-76;115,-11;-29,32;74,34;-17,-76;107,-2;-37,28;65,41",
    },
    {
      // Charge Shot, charging in the air.
      characterIds: IDS,
      actionStateIds: [0xe7],
      poseFrame: 30,
      joints:
        "0,400;-120,437;-116,435;-207,354;-197,314;-205,310;-43,438;-112,429;-22,386;-24,384;7,271;204,265;-69,247;59,159;114,-14;192,-63;-104,247;-15,114;-179,73;-167,-29",
    },
  ],
};
