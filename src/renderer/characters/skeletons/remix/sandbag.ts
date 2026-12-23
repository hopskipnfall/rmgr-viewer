// Sandbag's poses (see ../remixSkeletons.ts).
import type { RemixPoses } from "../remixSkeletons.js";

const IDS = [0x3c];

export const SANDBAG: RemixPoses = {
  attacks: [
    {
      // Get-up attack from face down.
      characterIds: IDS,
      actionStateIds: [0x4f],
      frames: [21, 25],
      poseFrame: 22,
      joints: "-117,324;-142,314;-56,270;-187,350;-506,379",
    },
    {
      // Get-up attack from face up.
      characterIds: IDS,
      actionStateIds: [0x50],
      frames: [19, 20],
      poseFrame: 20,
      joints: "-12,159;-14,168;-100,71;-12,232;108,428",
    },
    {
      // Fast ledge attack.
      characterIds: IDS,
      actionStateIds: [0x5d],
      frames: [5, 8],
      poseFrame: 6,
      counterOffset: 1,
      joints: "62,181;70,187;-52,169;99,130;206,158",
    },
    {
      // Slow ledge attack.
      characterIds: IDS,
      actionStateIds: [0x5f],
      frames: [10, 15],
      poseFrame: 12,
      counterOffset: 1,
      joints: "27,309;29,320;141,360;0,249;-266,79",
    },
    {
      // Jab 1.
      characterIds: IDS,
      actionStateIds: [0xbe],
      frames: [6, 9],
      poseFrame: 7,
      joints: "50,362;62,334;179,408;52,275;-138,7",
    },
    {
      // Jab 2.
      characterIds: IDS,
      actionStateIds: [0xbf],
      frames: [5, 8],
      poseFrame: 6,
      joints: "69,372;77,344;2,464;71,285;152,4",
    },
    {
      // Dash attack.
      characterIds: IDS,
      actionStateIds: [0xc0],
      frames: [7, 26],
      poseFrame: 11,
      counterOffset: 1,
      joints: "-19,305;-22,299;13,423;-73,265;-366,274",
    },
    {
      // Forward tilt, up.
      characterIds: IDS,
      actionStateIds: [0xc1],
      frames: [10, 16],
      poseFrame: 12,
      joints: "45,454;43,416;-45,508;74,373;-153,139",
    },
    {
      // Forward tilt, mid-up.
      characterIds: IDS,
      actionStateIds: [0xc2],
      frames: [10, 16],
      poseFrame: 12,
      joints: "45,454;41,416;-38,512;70,371;-176,157",
    },
    {
      // Forward tilt.
      characterIds: IDS,
      actionStateIds: [0xc3],
      frames: [10, 16],
      poseFrame: 12,
      joints: "45,454;39,418;-30,516;64,369;-202,183",
    },
    {
      // Forward tilt, mid-down.
      characterIds: IDS,
      actionStateIds: [0xc4],
      frames: [10, 16],
      poseFrame: 12,
      joints: "45,454;38,418;-25,518;60,368;-215,199",
    },
    {
      // Forward tilt, down.
      characterIds: IDS,
      actionStateIds: [0xc5],
      frames: [10, 16],
      poseFrame: 12,
      joints: "45,454;38,419;-22,519;58,368;-221,207",
    },
    {
      // Up tilt.
      characterIds: IDS,
      actionStateIds: [0xc7],
      frames: [9, 24],
      poseFrame: 19,
      joints: "47,432;53,413;31,274;109,443;152,295",
    },
    {
      // Down tilt.
      characterIds: IDS,
      actionStateIds: [0xc9],
      frames: [9, 16],
      poseFrame: 12,
      joints: "37,176;43,150;144,229;19,84;15,174",
    },
    {
      // Forward smash, up.
      characterIds: IDS,
      actionStateIds: [0xca],
      frames: [17, 24],
      poseFrame: 20,
      joints: "51,462;57,456;-74,467;99,398;345,595",
    },
    {
      // Forward smash.
      characterIds: IDS,
      actionStateIds: [0xcc],
      frames: [17, 24],
      poseFrame: 20,
      joints: "51,462;60,456;-63,496;87,388;367,523",
    },
    {
      // Forward smash, down.
      characterIds: IDS,
      actionStateIds: [0xce],
      frames: [17, 21],
      poseFrame: 20,
      joints: "51,462;63,453;-52,512;79,383;373,473",
    },
    {
      // Up smash.
      characterIds: IDS,
      actionStateIds: [0xcf],
      frames: [5, 12],
      poseFrame: 8,
      joints: "33,539;26,515;-87,546;46,462;304,281",
    },
    {
      // Down smash.
      characterIds: IDS,
      actionStateIds: [0xd0],
      frames: [9, 23],
      poseFrame: 11,
      joints: "7,191;-8,179;-149,158;52,133;174,167",
    },
    {
      // Neutral air.
      characterIds: IDS,
      actionStateIds: [0xd1],
      frames: [5, 28],
      poseFrame: 9,
      joints: "0,341;12,317;-3,452;-31,276;-285,185",
    },
    {
      // Forward air.
      characterIds: IDS,
      actionStateIds: [0xd2],
      frames: [8, 29],
      poseFrame: 10,
      joints: "0,407;0,376;-54,496;43,338;346,364",
    },
    {
      // Back air.
      characterIds: IDS,
      actionStateIds: [0xd3],
      frames: [8, 19],
      poseFrame: 8,
      joints: "-71,377;-66,371;-201,413;-14,319;0,44",
    },
    {
      // Up air.
      characterIds: IDS,
      actionStateIds: [0xd4],
      frames: [6, 14],
      poseFrame: 9,
      joints: "-33,495;-26,508;-35,420;-4,574;252,661",
    },
    {
      // Down air.
      characterIds: IDS,
      actionStateIds: [0xd5],
      frames: [8, 25],
      poseFrame: 12,
      joints: "0,322;-8,301;-148,327;35,239;21,-12",
    },
    {
      // Jab 3.
      characterIds: IDS,
      actionStateIds: [0xdc],
      frames: [6, 10],
      poseFrame: 8,
      joints: "96,462;111,444;77,518;152,401;86,279",
    },
    {
      // Rapid jab.
      characterIds: IDS,
      actionStateIds: [0xde],
      frames: [5, 37],
      poseFrame: 21,
      counterOffset: 1,
      loopFrames: 40,
      joints: "203,372;204,341;141,424;188,291;239,17",
    },
  ],
  actions: [
    {
      // Hanging from the ledge: catching it and waiting.
      characterIds: IDS,
      actionStateIds: [0x54, 0x55],
      poseFrame: 30,
      joints: "0,417;2,397;26,536;2,345;-162,60",
    },
    {
      // Grab, while the grab box is out.
      characterIds: IDS,
      actionStateIds: [0xa6],
      frames: [7, 7],
      poseFrame: 7,
      joints: "49,409;62,378;169,415;38,323;-165,79",
    },
    {
      // Holding a grabbed fighter.
      characterIds: IDS,
      actionStateIds: [0xa7, 0xa8],
      poseFrame: 3,
      joints: "-30,409;-17,474;90,511;-44,343;-239,93",
    },
    {
      // Forward throw, the whole of it.
      characterIds: IDS,
      actionStateIds: [0xa9],
      poseFrame: 23,
      joints: "188,388;189,354;273,407;132,336;-151,294",
    },
    {
      // Back throw, the whole of it.
      characterIds: IDS,
      actionStateIds: [0xaa],
      poseFrame: 16,
      joints: "109,487;112,425;240,472;58,428;-83,722",
    },
    {
      // Being held by another fighter.
      characterIds: IDS,
      actionStateIds: [0xab, 0xac],
      poseFrame: 4,
      joints: "0,352;7,418;-93,509;-3,285;-60,106",
    },
    {
      // Falcon Punch.
      characterIds: IDS,
      actionStateIds: [0xe4],
      frames: [43, 47],
      poseFrame: 45,
      joints: "254,282;257,253;240,344;222,208;-52,215",
    },
    {
      // Falcon Punch.
      characterIds: IDS,
      actionStateIds: [0xe5],
      frames: [43, 47],
      poseFrame: 45,
      joints: "0,293;7,259;-25,368;-6,241;-148,252",
    },
    {
      // Falcon Kick.
      characterIds: IDS,
      actionStateIds: [0xe6],
      frames: [13, 32],
      poseFrame: 22,
      joints: "-70,287;-58,261;66,327;-106,203;-225,-103",
    },
    {
      // Falcon Kick landing.
      characterIds: IDS,
      actionStateIds: [0xe8],
      frames: [1, 1],
      poseFrame: 1,
      counterOffset: 1,
      joints: "0,225;7,217;73,333;0,158;-171,-119",
    },
    {
      // Falcon Kick.
      characterIds: IDS,
      actionStateIds: [0xe9],
      frames: [13, 32],
      poseFrame: 22,
      joints: "3,385;-44,404;71,475;-44,338;-326,356",
    },
    {
      // Falcon Dive, while it can grab.
      characterIds: IDS,
      actionStateIds: [0xeb],
      frames: [14, 45],
      poseFrame: 30,
      joints: "92,410;97,406;111,518;47,360;-150,165",
    },
    {
      // Falcon Dive, holding the catch.
      characterIds: IDS,
      actionStateIds: [0xec],
      poseFrame: 9,
      joints: "9,232;59,277;129,345;-41,187;-316,79",
    },
    {
      // Falcon Dive, leaping off the catch.
      characterIds: IDS,
      actionStateIds: [0xed],
      poseFrame: 31,
      joints: "-104,302;-70,293;-116,318;-3,291;270,176",
    },
    {
      // Falcon Dive, while it can grab.
      characterIds: IDS,
      actionStateIds: [0xee],
      frames: [14, 45],
      poseFrame: 30,
      joints: "92,294;97,290;111,402;47,244;-150,48",
    },
  ],
};
