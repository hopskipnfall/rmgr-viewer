// Dark Samus's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x22, 0x57];

export const DARK_SAMUS_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 14,
    joints:
      "0,435;96,461;96,461;114,394;141,314;139,299;18,485;-22,492;-82,479;-82,479;-176,414;-294,257;7,311;98,187;-65,182;-102,96;-54,321;-141,193;-312,122;-372,61",
  },
  {
    // Running, the other stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [13, 24],
    poseFrame: 14,
    counterOffset: 1,
    loopFrames: 24,
    joints:
      "0,435;114,416;114,416;98,326;154,261;170,249;62,442;6,454;-37,452;-37,452;-146,422;-289,310;-7,289;99,190;-55,160;-106,77;-62,299;-175,186;-329,85;-359,-13",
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
      "0,435;93,461;93,461;88,394;128,314;131,299;31,485;-21,492;-70,479;-70,479;-171,415;-284,257;-4,311;95,187;-83,183;-134,95;-58,321;-154,194;-304,101;-326,0",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 3,
    joints:
      "0,435;83,480;83,480;72,408;136,347;142,335;27,502;-30,503;-70,489;-70,489;-162,411;-177,231;-5,324;112,233;-28,145;-2,47;-56,331;-134,190;-301,138;-321,37",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints:
      "0,428;51,518;51,518;68,411;42,443;51,441;0,548;-48,535;-85,518;-85,518;-30,410;106,404;13,352;83,208;63,26;142,-9;-35,352;31,225;-30,64;21,19",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [16, 26],
    poseFrame: 16,
    counterOffset: 1,
    joints:
      "0,400;6,412;6,412;-93,397;-189,358;-211,351;90,401;30,434;110,406;110,406;25,373;159,248;-47,278;-11,193;-154,163;-217,82;-1,267;5,107;-156,157;-161,54",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 15],
    poseFrame: 8,
    counterOffset: 1,
    joints:
      "0,400;68,405;68,405;115,327;180,244;194,236;-32,404;4,426;-110,368;-110,368;-99,272;-277,212;50,228;101,105;78,110;36,17;-15,214;-136,130;-33,85;-50,-12",
  },
  {
    // Crouching to jump.
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15, 0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 4,
    joints:
      "32,183;105,220;105,220;-12,255;-10,150;-26,124;144,214;97,266;105,220;105,220;-4,268;24,73;-1,113;159,112;-12,30;88,10;-1,113;159,106;-6,20;92,-2",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 28,
    joints:
      "0,404;88,560;89,560;136,480;155,479;159,481;11,581;-29,546;-83,546;-84,546;-148,469;-235,301;21,386;145,327;19,247;-3,147;-29,388;-62,361;-54,269;-67,168",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 22,
    joints:
      "11,404;10,592;10,592;16,520;109,479;126,468;-43,605;-91,605;-121,557;-121,557;-177,460;-159,271;4,411;87,295;97,114;134,37;-39,402;43,457;-29,309;3,216",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 15,
    joints:
      "0,325;128,327;128,327;150,350;237,294;253,281;60,366;33,362;-30,412;-30,412;-87,475;-283,497;-6,274;64,168;-77,97;-118,4;-63,280;-183,227;-64,184;-74,92",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 35,
    joints:
      "-40,280;-128,398;-128,398;-65,323;-33,419;-19,436;-181,371;-157,321;-183,289;-183,289;-222,183;-285,2;0,310;82,209;-97,144;-129,53;-19,272;-16,111;-75,-65;-72,-168",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 6,
    joints:
      "-4,404;-29,494;-29,494;-120,429;-32,396;-22,382;-4,525;-73,511;-29,494;-29,494;61,415;98,420;-21,328;139,337;58,165;92,67;-20,328;102,224;-10,69;64,-3",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 2,
    joints:
      "2,325;34,411;34,411;-36,311;69,300;92,281;70,427;3,446;34,411;34,411;-4,298;157,292;-15,249;127,175;-63,168;-78,66;-14,249;133,185;-31,88;1,-10",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 1,
    joints:
      "0,204;10,297;10,297;60,237;126,259;143,246;44,316;-25,329;10,297;10,297;84,221;182,124;-7,127;124,219;59,40;149,-11;-7,127;152,103;-36,72;-29,-30",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 14,
    joints:
      "0,294;92,207;92,207;78,328;145,299;151,301;62,194;8,174;-23,212;-23,212;-136,167;-51,283;22,375;32,450;27,593;27,682;-44,366;-143,467;-103,491;-149,578",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 48,
    joints:
      "-30,30;204,496;204,496;201,377;264,381;287,367;240,512;172,531;204,496;204,496;197,378;370,283;136,344;56,205;-43,43;48,2;136,344;68,199;-15,28;81,6",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 20,
    joints:
      "-31,444;-164,357;-165,356;-200,257;-210,172;-193,147;-147,452;-95,481;-67,498;-67,498;-20,492;-8,672;16,375;165,314;291,171;379,118;18,362;71,514;197,374;292,334",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 23,
    joints:
      "-87,461;-81,522;-81,522;-199,511;-180,459;-188,435;1,517;-23,546;15,502;15,503;-17,500;169,561;-106,362;48,347;162,196;264,215;-111,377;44,394;197,292;297,270",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 4,
    joints:
      "-14,302;110,330;110,330;182,236;276,193;292,167;104,274;101,340;49,279;49,279;105,170;295,117;-47,373;-112,498;-62,681;-107,774;-90,339;-169,474;-185,649;-238,738",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 10,
    joints:
      "-16,283;-121,216;-121,216;-242,233;-322,229;-349,241;-36,163;-31,181;33,160;33,159;145,160;303,98;-43,350;-97,427;-149,562;-164,524;23,338;44,433;50,619;51,702",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 1,
    joints:
      "0,300;-95,387;-95,387;-121,308;-46,248;-41,220;-4,426;47,416;91,402;91,402;142,330;218,214;-9,219;50,72;17,-115;20,-199;38,234;6,101;-112,11;-151,-84",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 3,
    joints:
      "-24,226;-132,162;-132,162;-162,49;-129,37;-114,19;-128,262;-132,270;-90,322;-90,322;16,374;-87,396;53,190;121,327;225,168;327,184;53,204;186,191;344,175;389,256",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 8,
    joints:
      "-22,281;3,153;3,153;4,31;101,42;124,23;-57,171;9,173;-53,236;-53,235;-97,344;-280,287;25,343;-14,499;-58,684;-156,711;25,343;62,498;127,677;67,743",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 8,
    joints:
      "-6,295;81,189;81,188;41,106;40,4;59,-17;11,194;69,215;-19,267;-19,267;-74,339;-266,383;23,367;-102,469;-9,634;-75,712;22,367;-24,514;138,612;88,692",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 8,
    joints:
      "-5,301;129,267;129,267;145,176;207,94;235,90;70,235;102,291;3,281;3,281;-93,301;-275,229;-20,378;-181,381;-153,567;-240,621;-20,378;-135,470;-63,641;-152,678",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 10,
    joints:
      "0,400;211,434;211,434;249,320;210,227;201,207;125,472;174,451;67,453;66,453;17,357;-159,307;115,269;-24,216;-95,44;-193,12;87,291;-63,233;40,90;-35,19",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 7,
    joints:
      "-48,403;-13,416;-13,416;-29,341;60,311;79,306;-47,420;-92,430;-135,396;-135,396;-205,307;-181,111;-92,250;46,177;183,45;259,7;-118,234;-21,247;-83,95;-26,14",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints:
      "0,400;-3,479;-3,479;43,366;116,406;129,407;45,509;-21,496;45,479;45,479;80,364;209,507;21,313;143,211;125,22;224,-2;38,313;16,157;-121,24;-46,-3",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb5],
    poseFrame: 7,
    joints:
      "6,-6;93,11;93,11;137,-76;236,-80;253,-78;128,13;102,77;93,48;93,48;117,-64;307,-25;-64,-46;83,-105;51,-293;150,-275;-64,-32;24,-162;20,-351;121,-368",
  },
  {
    // Swung by Mario's or Luigi's back throw.
    // Caught in Fox's forward throw.
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xb6, 0xb7, 0xbc],
    poseFrame: 1,
    joints:
      "-58,-73;-106,14;-106,14;-149,-48;-57,-74;-44,-91;-86,49;-142,7;-106,14;-106,14;-179,-81;-229,-268;-91,-143;-107,-302;-289,-356;-262,-456;-91,-143;-51,-298;-172,-445;-79,-482",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 6,
    joints:
      "15,20;34,-75;34,-76;113,-126;205,-102;222,-79;45,-99;-24,-98;-3,-70;-3,-70;-100,-120;-97,-84;16,97;175,72;156,260;243,316;3,98;150,145;83,320;170,375",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 7,
    joints:
      "24,386;30,479;30,479;66,502;159,526;188,516;54,504;-16,503;19,477;19,477;-66,502;-5,432;21,308;52,151;-13,-27;77,-73;17,308;54,152;-11,-27;87,-62",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 5,
    joints:
      "-58,-73;-63,19;-64,19;-18,29;71,8;93,-13;-28,46;-98,45;-53,21;-53,21;-127,72;-57,36;-65,-151;73,-230;99,-418;194,-456;-61,-150;93,-197;159,-375;257,-358",
  },
  {
    // Thrown by Fox's forward throw.
    characterIds: IDS,
    actionStateIds: [0xbb],
    poseFrame: 4,
    joints:
      "-58,161;15,240;16,240;86,218;181,182;204,163;30,240;-28,278;-32,233;-32,233;7,121;66,-60;-100,105;-86,-54;-252,-128;-267,-230;-117,102;-110,-58;-236,-199;-146,-250",
  },
];
