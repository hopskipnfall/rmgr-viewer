// Marina's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x3f];

export const MARINA_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 13,
    joints:
      "0,267;25,208;143,282;222,249;229,235;293,195;87,308;102,342;-68,480;-334,485;29,315;-75,332;-88,312;-122,272;52,190;179,177;211,65;-20,202;-121,123;-193,217",
  },
  {
    // Running, the other stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [17, 31],
    poseFrame: 17,
    counterOffset: 1,
    loopFrames: 31,
    joints:
      "0,267;23,211;16,316;-67,309;-49,284;-28,225;62,323;74,359;-95,462;-351,545;112,312;155,255;184,242;237,209;-2,204;-115,142;-193,231;35,188;147,125;175,10",
  },
  {
    // Running, one stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [1, 16],
    poseFrame: 1,
    counterOffset: 1,
    loopFrames: 31,
    joints:
      "0,267;25,209;130,301;210,257;213,244;269,200;69,316;80,352;-89,455;-347,453;9,313;-98,313;-100,288;-114,237;46,198;173,182;216,72;-14,193;-122,124;-199,214",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 17,
    joints:
      "0,267;-54,140;85,172;143,158;151,133;214,64;43,183;69,207;-40,370;-227,363;-8,179;-99,228;-110,208;-141,170;-43,146;81,120;75,4;-94,129;30,110;11,-4",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 9,
    joints:
      "0,267;5,193;43,307;38,247;65,229;124,177;-22,309;-24,347;-190,425;-283,308;-76,298;-136,252;-112,259;-62,263;30,176;91,75;63,-9;-24,176;-34,51;-104,-4",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [20, 28],
    poseFrame: 20,
    counterOffset: 1,
    joints:
      "0,267;101,189;37,291;-68,284;-94,270;-189,270;129,282;143,311;-23,390;-368,487;218,255;305,193;317,208;345,227;46,196;-13,143;-14,79;149,161;121,53;76,1",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 19],
    poseFrame: 10,
    counterOffset: 1,
    joints:
      "0,267;-3,172;117,254;199,210;205,188;268,129;43,263;48,290;120,449;196,803;-33,254;-135,230;-129,211;-128,169;29,170;141,110;178,2;-51,155;29,69;-76,22",
  },
  {
    // Crouching to jump.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15],
    poseFrame: 7,
    joints:
      "0,267;-37,97;66,200;155,255;185,247;275,276;-21,214;-8,249;-69,398;-138,419;-105,211;-178,289;-184,280;-206,258;19,102;69,40;116,-14;-78,62;-25,56;-119,-5",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 18,
    joints:
      "0,267;30,215;117,302;203,356;226,377;293,441;67,329;79,365;-62,459;-212,427;19,339;-81,373;-75,353;-70,309;47,188;15,78;-43,-26;7,209;118,169;93,53",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 5,
    joints:
      "0,267;-101,180;-67,288;29,240;60,229;148,227;-76,298;-59,331;-157,477;-387,401;-79,290;-172,261;-169,249;-165,216;-77,169;9,151;-3,52;-112,161;-8,85;77,3",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 5,
    joints:
      "0,267;-53,104;-9,225;96,205;117,199;207,198;-77,221;-71,258;-146,301;-96,474;-135,203;-238,195;-245,179;-260,163;-9,94;106,84;182,53;-79,88;-22,135;-106,70",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 5,
    joints:
      "0,267;-16,83;18,207;125,213;145,211;231,230;-44,199;-38,236;-106,411;-156,417;-95,178;-195,195;-197,183;-198,167;24,74;138,78;186,48;-37,66;-4,126;-97,68",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 8,
    joints:
      "0,267;-41,156;2,269;46,224;78,230;167,239;-27,275;-16,310;-82,476;51,714;-49,264;-104,313;-87,304;-64,282;-11,141;54,55;61,-4;-62,138;28,59;-39,-5",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 6,
    joints:
      "0,267;-36,145;37,259;114,231;140,234;234,244;-30,264;-25,300;-27,447;129,682;-89,252;-151,320;-148,310;-152,287;11,135;28,17;42,-53;-71,125;-34,60;-151,57",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 6,
    joints:
      "0,267;-45,124;21,235;43,141;76,142;170,146;-1,233;13,265;-70,444;-119,707;-20,213;-114,210;-119,178;-132,115;-28,115;80,46;59,-56;-62,99;-18,-19;-136,-13",
  },
  {
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 6,
    joints:
      "0,267;-41,84;70,177;160,235;192,229;276,266;-15,196;2,228;-30,359;-15,508;-99,196;-145,293;-156,285;-187,268;13,94;67,61;114,2;-78,45;-24,76;-115,10",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 16,
    joints:
      "0,267;-33,82;-83,-51;-162,-100;-169,-127;-231,-196;-10,-32;0,-66;-124,-9;-272,-10;65,1;133,-36;121,-41;102,-44;-73,76;20,98;-62,161;8,117;96,154;83,228",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 4,
    joints:
      "0,267;64,241;71,350;10,357;-6,363;-76,411;70,361;77,398;-79,563;-308,493;78,356;152,334;175,334;218,325;56,223;52,95;-17,-2;57,230;49,103;-19,5",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 14,
    joints:
      "0,267;-11,256;-153,225;-176,129;-177,103;-142,17;-113,293;-144,313;-277,350;-414,21;-61,362;-6,356;-3,385;7,397;-1,255;125,231;213,151;2,234;39,357;123,272",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 23,
    joints:
      "0,267;-5,257;16,349;-78,311;-70,299;-72,216;65,349;84,382;65,508;-287,443;112,331;62,318;94,313;154,287;-3,228;119,203;180,101;-11,254;114,242;203,171",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 23,
    joints:
      "0,267;29,193;33,65;6,74;-11,34;-85,-21;5,77;4,41;53,-100;372,-251;-30,104;-69,175;-94,160;-102,159;43,217;-37,313;43,401;22,200;-25,316;70,388",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 14,
    joints:
      "0,267;53,254;-40,355;-44,459;-76,462;-151,521;-65,271;-100,271;-293,229;-129,482;-75,189;-93,113;-116,94;-154,49;81,302;142,291;229,358;57,199;152,113;133,65",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 14,
    joints:
      "0,267;0,192;16,291;59,204;80,199;160,155;-13,310;-18,347;-169,378;-91,297;-31,315;-68,236;-53,211;-29,156;46,175;18,50;-6,-66;-48,175;-55,53;-22,29",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 8,
    joints:
      "0,267;-78,217;-92,310;-102,267;-75,280;-28,304;-77,334;-76,372;-28,647;158,437;-53,344;-134,372;-120,391;-94,421;-79,188;48,170;-3,67;-76,212;-109,119;-223,146",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 10,
    joints:
      "0,267;71,522;-8,452;-45,532;-63,560;-117,614;-30,459;-68,451;-107,341;248,368;-44,482;-73,560;-82,589;-91,648;95,520;9,612;96,690;76,541;-5,634;65,730",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 10,
    joints:
      "0,267;87,110;-5,50;-46,136;-63,165;-122,225;-16,49;-54,42;-90,-71;271,-58;-19,64;-38,137;-44,161;-48,211;105,112;18,207;110,281;99,124;16,220;88,315",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 15,
    joints:
      "0,267;-111,135;-8,170;-1,63;3,38;32,-51;-1,181;37,180;217,5;-19,-119;-3,177;6,97;9,72;6,18;-127,128;-31,46;-108,-40;-126,129;-23,56;-92,-40",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 8,
    joints:
      "0,267;27,113;131,146;63,228;33,215;-60,230;141,150;172,171;36,291;-260,457;138,139;196,49;201,47;217,56;11,101;-90,22;-186,8;9,127;30,2;-85,29",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 27,
    joints:
      "0,267;-17,93;-3,202;97,170;129,176;222,170;-62,202;-62,240;-111,381;-9,116;-107,193;-192,169;-198,162;-215,140;25,83;146,67;205,-7;-57,69;68,100;-4,8",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 3,
    joints:
      "0,267;-15,209;73,322;157,279;163,306;134,328;-20,327;-21,365;-150,474;-102,329;-112,318;-195,274;-182,254;-154,208;38,191;38,64;113,2;-67,193;-71,96;-116,2",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb5],
    poseFrame: 2,
    joints:
      "0,267;-67,-72;-17,32;-62,-31;-52,-38;-71,-87;-44,45;-35,82;-220,145;-376,-27;-64,41;-157,1;-161,-28;-176,-85;-54,-94;-44,-217;-123,-303;-104,-74;-31,-178;-121,-241",
  },
  {
    // Swung by Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb6],
    poseFrame: 3,
    joints:
      "0,267;-74,-30;-57,83;-90,-12;-93,-25;-106,-104;-86,89;-90,127;-240,30;-235,-187;-103,82;-154,-12;-148,-44;-142,-108;-59,-49;-144,-144;-224,-229;-107,-38;-40,-148;-142,-195",
  },
  {
    // Caught in Fox's forward throw.
    // Thrown by Fox's forward throw.
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xb7, 0xbb, 0xbc],
    poseFrame: 1,
    joints:
      "0,267;0,267;-3,379;-3,362;-2,362;-50,371;-9,386;-8,425;-182,520;-446,544;-3,380;-2,363;-1,363;-1,353;-2,250;-2,122;-2,3;-2,250;-2,122;-2,3",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 3,
    joints:
      "0,267;35,17;36,-80;-34,-54;-56,-48;-147,-35;50,-100;57,-137;47,-310;-292,-303;73,-104;149,-131;180,-128;243,-117;29,40;117,132;78,244;50,27;23,149;-6,262",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 2,
    joints:
      "0,267;-18,195;-9,298;-2,316;0,323;-44,334;-2,314;5,351;-1,528;-332,527;13,313;54,331;72,335;101,337;-21,175;58,74;13,-36;-8,183;48,74;-10,-29",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 16,
    joints:
      "0,267;-58,-131;-17,-28;-57,-46;-34,-51;-9,-49;-36,-13;-28,24;-75,136;-387,264;-48,-16;-51,-41;-43,-49;-37,-69;-45,-151;51,-236;76,-351;-64,-144;62,-160;114,-263",
  },
];
