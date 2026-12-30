// Goemon's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x41, 0x5c];

export const GOEMON_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    characterIds: IDS,
    actionStateIds: [0x0f],
    poseFrame: 9,
    joints:
      "0,157;2,190;64,211;99,187;108,193;73,164;43,253;57,274;35,569;1,264;-35,284;-81,268;-90,256;-16,176;-72,161;-125,206;-180,159;-6,169;48,150;79,88;147,117",
  },
  {
    // Running, the other stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [14, 25],
    poseFrame: 15,
    counterOffset: 1,
    loopFrames: 25,
    joints:
      "0,157;-2,163;-17,231;-48,253;-101,235;-162,206;35,229;50,248;36,543;68,193;108,177;119,176;111,189;-15,145;42,131;64,66;135,81;-11,143;-54,106;-109,147;-173,107",
  },
  {
    // Running, one stride.
    characterIds: IDS,
    actionStateIds: [0x10],
    frames: [1, 13],
    poseFrame: 2,
    counterOffset: 1,
    loopFrames: 25,
    joints:
      "0,157;0,172;57,198;88,172;115,164;94,125;38,237;52,257;30,551;-1,243;-40,260;-83,242;-90,229;-15,155;-61,121;-119,160;-175,114;-10,152;46,137;57,68;129,88",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 9,
    joints:
      "0,157;23,73;83,88;115,70;161,44;212,-10;76,127;96,142;148,439;43,138;9,163;-37,201;-60,211;3,59;8,40;-29,9;1,-6;29,47;76,78;93,11;167,0",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints:
      "2,130;2,131;-26,188;-41,155;-21,134;30,81;4,206;11,219;52,514;32,185;34,146;90,166;103,179;15,109;58,74;55,4;127,5;-4,109;18,89;28,33;102,17",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [17, 23],
    poseFrame: 21,
    counterOffset: 1,
    joints:
      "0,157;15,181;61,215;82,180;102,170;69,137;50,248;61,270;100,566;21,247;-20,257;-41,231;-34,216;-7,168;-49,128;-101,82;-63,23;15,156;50,110;91,54;164,66",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 16],
    poseFrame: 4,
    counterOffset: 1,
    joints:
      "0,157;0,76;-103,82;-134,53;-179,14;-235,-3;-37,141;-43,163;9,460;48,167;86,150;139,126;164,124;-26,36;-59,77;-64,8;-34,-6;47,77;98,55;119,7;193,-3",
  },
  {
    // Crouching to jump.
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15, 0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 4,
    joints:
      "0,157;-14,89;72,131;90,146;128,147;129,110;20,148;35,165;86,443;-50,135;-74,161;-88,166;-76,164;3,73;60,60;12,10;84,2;-55,75;-9,72;-43,12;-13,4",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 8,
    joints:
      "-4,151;-4,151;17,204;-13,212;-46,235;-45,224;27,222;43,239;-109,493;18,204;-15,210;-53,230;-57,242;-4,130;85,134;86,65;158,72;-4,130;-7,78;-45,20;-46,-55",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 33,
    joints:
      "0,157;-53,165;-109,190;-108,190;-88,196;-20,198;-127,200;-150,209;-380,395;-109,193;-106,208;-87,239;-73,250;-53,143;20,176;32,109;101,131;-53,143;-16,99;-20,30;41,-14",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 24,
    joints:
      "0,158;10,162;14,118;-26,110;-82,124;-123,186;8,99;-7,80;-201,-146;16,118;-23,124;-77,141;-90,150;8,184;-48,168;-61,236;-131,231;8,184;-39,217;-33,285;-103,313",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 20,
    joints:
      "0,157;-29,242;-57,167;-58,156;-70,146;-70,191;-64,148;-79,129;157,-48;-57,166;-53,170;-58,179;-68,186;-12,227;8,285;71,259;106,322;-12,227;36,257;43,189;102,234",
  },
  {
    // Falling with a jump left.
    characterIds: IDS,
    actionStateIds: [0x1a],
    poseFrame: 8,
    joints:
      "0,157;0,157;-11,212;-15,224;-21,246;-57,220;-6,232;7,252;45,546;-11,213;-16,227;-17,242;-12,239;-3,136;18,81;35,14;88,-28;-3,136;13,84;-54,85;-26,19",
  },
  {
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1b],
    poseFrame: 8,
    joints:
      "0,157;0,157;-29,215;-58,243;-93,281;-149,269;-31,235;-25,258;-18,556;-29,216;-54,247;-84,289;-91,298;-8,137;54,140;42,73;111,52;-8,137;1,80;-24,15;18,-47",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 10,
    joints:
      "0,157;-21,30;-67,58;-57,98;-36,155;30,185;-86,69;-97,91;-266,332;-71,60;-56,96;-34,148;-36,182;-3,16;29,56;77,19;146,44;-4,17;19,70;85,90;95,162",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 13,
    joints:
      "0,110;0,109;65,66;38,59;65,97;39,138;45,51;65,66;308,1;2,66;13,102;40,150;54,165;25,142;46,193;-2,231;23,244;-38,119;-58,158;-94,182;-54,211",
  },
  {
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x23, 0x24],
    poseFrame: 26,
    joints:
      "0,157;76,129;108,172;68,170;33,188;-27,169;116,194;130,214;40,496;103,182;119,157;164,125;192,107;68,106;42,54;-6,4;57,-26;69,112;50,56;-3,13;63,-23",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 23,
    joints:
      "-6,150;-6,150;-34,201;-37,227;-39,250;-91,261;-78,167;-89,160;-296,-32;-85,125;-114,143;-157,167;-153,174;19,148;73,125;79,56;149,50;-1,122;38,148;88,106;150,148",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 23,
    joints:
      "-14,161;-14,161;-97,203;-119,187;-138,173;-192,202;-82,160;-88,147;-132,-120;-32,118;-47,91;-68,53;-54,53;-11,169;47,174;79,113;122,172;21,142;33,181;74,128;127,172",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 5,
    joints:
      "-27,225;-27,225;-14,151;-1,120;11,92;-12,68;9,160;23,159;324,182;13,203;33,222;63,248;46,252;-28,232;8,270;68,305;66,357;-16,259;19,304;71,347;52,414",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 36,
    joints:
      "-26,101;-26,101;-71,19;-74,-23;-77,-60;-27,-114;-101,97;-115,94;-369,5;-92,177;-78,202;-95,218;-95,233;-1,63;30,49;63,31;130,47;-8,144;24,178;64,216;112,241",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 13,
    joints:
      "0,118;0,118;-17,186;23,189;82,194;132,143;-25,188;-31,212;-158,435;-20,155;-37,132;-38,107;-35,91;24,98;58,53;102,3;67,-53;-36,98;-41,54;-49,5;-41,-44",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 18,
    joints:
      "14,94;14,94;18,150;27,187;37,220;4,264;-45,135;-59,136;-343,43;-77,99;-87,59;-99,1;-93,-19;17,82;61,112;62,44;127,11;5,65;4,7;-45,-31;-30,-101",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 8,
    joints:
      "0,282;0,281;-39,240;-53,208;-71,176;-133,144;-39,217;-33,203;182,-8;-19,226;-37,191;-62,140;-73,123;4,304;38,347;81,397;23,436;20,296;78,305;146,315;120,382",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 8,
    joints:
      "2,157;2,157;8,101;-3,62;-13,26;-54,-23;10,82;14,68;198,-170;8,101;-3,61;-18,3;-29,-14;-1,179;-23,224;22,276;-50,285;-1,179;-24,226;19,279;-55,290",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 21,
    joints:
      "40,101;40,101;8,55;-29,56;-62,57;-128,88;-3,39;-16,31;-269,-119;8,54;-30,55;-84,57;-79,48;47,121;-4,95;14,160;-56,154;47,121;-8,104;21,167;-54,168",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 13,
    joints:
      "-11,142;-11,142;90,121;121,136;152,157;162,230;16,71;20,65;72,-114;-71,58;-96,75;-130,99;-147,93;6,149;-47,174;-108,203;-153,174;-55,151;-61,207;-33,269;-79,302",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 7,
    joints:
      "-95,142;-19,218;-28,163;-70,165;-107,167;-150,222;-31,143;-39,130;-166,-137;-28,162;-70,163;-129,164;-148,173;-37,230;-72,208;-103,265;-126,208;-37,230;-74,206;-105,262;-134,197",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints:
      "0,157;-10,123;44,179;83,162;129,186;191,188;-6,199;1,222;-50,512;-58,180;-52,177;-4,202;18,226;11,102;47,60;3,12;74,-3;-38,102;-2,73;-38,14;0,1",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    // Swung by Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb5, 0xb6],
    poseFrame: 14,
    joints:
      "0,-63;0,-63;-14,-9;-36,-44;-55,-74;-127,-83;-20,10;-33,16;-313,112;-15,-9;-36,-43;-66,-94;-94,-112;-3,-85;-8,-137;-61,-180;5,-211;-3,-85;-3,-140;-53,-187;14,-219",
  },
  {
    // Caught in Fox's forward throw.
    // Thrown by Fox's forward throw.
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xb7, 0xbb, 0xbc],
    poseFrame: 1,
    joints:
      "0,157;0,157;0,213;0,213;0,213;-44,180;0,233;3,257;-104,533;0,214;0,214;1,214;20,211;-3,136;-1,78;0,9;72,0;-3,136;-2,78;-2,9;72,0",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 9,
    joints:
      "56,0;57,0;52,-40;81,-49;108,-58;159,-16;57,-75;65,-87;211,-351;61,-70;77,-42;101,-2;116,3;51,18;75,63;29,113;99,132;55,25;103,55;85,122;157,109",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 31,
    joints:
      "0,126;0,126;-16,182;-50,200;-99,225;-171,207;-1,202;-14,222;-214,399;14,182;36,206;67,240;74,271;-3,104;-22,50;-47,-13;21,-37;-3,104;13,49;35,-15;106,-6",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 7,
    joints:
      "0,-63;0,-63;-36,-9;-70,-34;-101,-55;-149,-80;-19,10;-19,10;-299,70;8,-9;3,-48;-7,-104;0,-126;-3,-85;-34,-124;-101,-139;-74,-200;-3,-85;40,-120;64,-185;119,-135",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 26,
    joints:
      "0,157;-19,65;43,70;2,61;-38,37;-65,-32;56,67;80,62;100,361;30,63;-12,68;-46,36;-52,23;-38,69;-76,24;-131,63;-173,4;-44,65;-85,24;-141,61;-181,-2",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 1,
    joints:
      "-157,142;-158,142;-71,198;-86,185;-99,173;-92,108;-158,216;-161,227;-314,474;-244,195;-275,190;-320,182;-331,171;-121,120;-73,92;-16,59;41,40;-197,120;-198,74;-194,7;-147,3",
  },
];
