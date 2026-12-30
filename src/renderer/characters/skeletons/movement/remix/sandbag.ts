// Sandbag's poses for moving, shielding, being launched and being thrown
// (see ../../remixSkeletons.ts).
import type { RemixPose } from "../../remixSkeletons.js";

const IDS = [0x3c];

export const SANDBAG_MOVEMENT: readonly RemixPose[] = [
  {
    // Dashing, legs apart.
    // Running.
    // Teetering on an edge.
    characterIds: IDS,
    actionStateIds: [0x0f, 0x10, 0x23, 0x24],
    poseFrame: 1,
    joints: "0,352;-7,419;-84,516;10,286;41,11",
  },
  {
    // Braking out of a run.
    characterIds: IDS,
    actionStateIds: [0x11],
    poseFrame: 4,
    joints: "38,339;40,321;182,331;7,278;-312,261",
  },
  {
    // Turning around, facing the new way.
    characterIds: IDS,
    actionStateIds: [0x12],
    poseFrame: 10,
    joints: "0,368;14,336;62,432;1,280;-151,3",
  },
  {
    // Turning at a run, after the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [20, 28],
    poseFrame: 25,
    counterOffset: 1,
    joints: "0,318;13,295;98,352;-15,253;-131,24",
  },
  {
    // Turning at a run, before the facing flips.
    characterIds: IDS,
    actionStateIds: [0x13],
    frames: [1, 19],
    poseFrame: 10,
    counterOffset: 1,
    joints: "0,286;-8,270;-108,354;-2,219;168,-64",
  },
  {
    // Crouching to jump.
    // Landing.
    // Landing out of a special or an aerial.
    characterIds: IDS,
    actionStateIds: [0x14, 0x15, 0x1f, 0x20, 0x3b, 0xdb],
    poseFrame: 3,
    joints: "0,253;24,191;99,247;-13,168;-171,-78",
  },
  {
    // First jump, forward.
    characterIds: IDS,
    actionStateIds: [0x16],
    poseFrame: 5,
    joints: "-9,409;2,378;-43,471;-29,326;-241,108",
  },
  {
    // First jump, backward.
    characterIds: IDS,
    actionStateIds: [0x17],
    poseFrame: 24,
    joints: "5,252;3,246;-102,173;44,285;369,351",
  },
  {
    // Second jump, forward.
    characterIds: IDS,
    actionStateIds: [0x18],
    poseFrame: 20,
    joints: "55,377;42,354;65,260;12,407;46,700",
  },
  {
    // Second jump, backward.
    characterIds: IDS,
    actionStateIds: [0x19],
    poseFrame: 18,
    joints: "-59,238;-54,267;39,171;-24,317;19,495",
  },
  {
    // Falling with a jump left.
    // Falling after the second jump.
    characterIds: IDS,
    actionStateIds: [0x1a, 0x1b],
    poseFrame: 10,
    joints: "0,467;-17,532;-87,638;20,403;-32,143",
  },
  {
    // Falling helpless.
    characterIds: IDS,
    actionStateIds: [0x3a],
    poseFrame: 1,
    joints: "0,293;30,269;-15,372;6,212;-3,-84",
  },
  {
    // Dropping through a platform.
    characterIds: IDS,
    actionStateIds: [0x21, 0x22],
    poseFrame: 11,
    joints: "81,221;46,216;-10,85;33,246;16,576",
  },
  {
    // Launched, hit high.
    characterIds: IDS,
    actionStateIds: [0x33],
    poseFrame: 25,
    joints: "0,467;-48,342;-172,335;105,443;377,569",
  },
  {
    // Launched, hit in the middle.
    characterIds: IDS,
    actionStateIds: [0x34],
    poseFrame: 25,
    joints: "0,467;-246,492;-323,538;-40,353;263,481",
  },
  {
    // Launched, hit low.
    characterIds: IDS,
    actionStateIds: [0x35],
    poseFrame: 7,
    joints: "0,403;-19,422;63,448;-45,477;39,760",
  },
  {
    // Launched straight up, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x36],
    poseFrame: 49,
    joints: "0,467;-27,344;-149,398;125,414;382,523",
  },
  {
    // Launched rolling, before the game pitches it.
    characterIds: IDS,
    actionStateIds: [0x37],
    poseFrame: 1,
    joints: "0,467;6,534;-87,628;-2,399;0,145",
  },
  {
    // Tumbling, drawn without the spin.
    characterIds: IDS,
    actionStateIds: [0x39],
    poseFrame: 3,
    joints: "0,352;25,168;-101,133;124,312;218,539",
  },
  {
    // Teching in place.
    characterIds: IDS,
    actionStateIds: [0x51],
    poseFrame: 14,
    joints: "2,421;-18,472;-106,445;22,495;-43,788",
  },
  {
    // Tech roll forward.
    characterIds: IDS,
    actionStateIds: [0x49],
    poseFrame: 10,
    joints: "-7,125;7,143;-17,47;-19,191;-119,467",
  },
  {
    // Tech roll back.
    characterIds: IDS,
    actionStateIds: [0x4a],
    poseFrame: 11,
    joints: "-6,108;-6,108;-81,46;41,156;52,440",
  },
  {
    // Roll forward.
    characterIds: IDS,
    actionStateIds: [0x9c],
    poseFrame: 13,
    joints: "142,91;137,83;2,44;155,104;460,207",
  },
  {
    // Roll back.
    characterIds: IDS,
    actionStateIds: [0x9d],
    poseFrame: 23,
    joints: "0,496;-31,489;61,457;-85,517;-319,696",
  },
  {
    // Shielding, without the stick's tilt.
    characterIds: IDS,
    actionStateIds: [0x98, 0x99, 0x9a, 0x9b],
    poseFrame: 4,
    joints: "45,395;60,367;61,463;48,308;-36,38",
  },
  {
    // Thrown by Donkey Kong's forward throw.
    characterIds: IDS,
    actionStateIds: [0xb5],
    poseFrame: 8,
    joints: "7,-6;-14,-39;65,18;-42,-53;-163,-322",
  },
  {
    // Swung by Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb6],
    poseFrame: 1,
    joints: "-77,-17;-73,-31;-62,56;-120,-68;-342,-211",
  },
  {
    // Caught in Fox's forward throw.
    // Thrown by Fox's forward throw.
    // Thrown by Fox's back throw.
    characterIds: IDS,
    actionStateIds: [0xb7, 0xbb, 0xbc],
    poseFrame: 1,
    joints: "0,352;0,419;-26,513;0,285;-103,8",
  },
  {
    // Carried by Donkey Kong.
    characterIds: IDS,
    actionStateIds: [0xb8],
    poseFrame: 11,
    joints: "157,471;168,483;138,389;167,537;4,753",
  },
  {
    // Released from Mario's or Luigi's back throw.
    characterIds: IDS,
    actionStateIds: [0xb9],
    poseFrame: 11,
    joints: "25,404;36,405;52,507;35,338;-53,45",
  },
  {
    // Thrown by another fighter.
    characterIds: IDS,
    actionStateIds: [0xba],
    poseFrame: 11,
    joints: "-61,-76;-50,-76;-39,24;-51,-143;-139,-436",
  },
  {
    // Crouching.
    characterIds: IDS,
    actionStateIds: [0x1c, 0x1d, 0x1e],
    poseFrame: 61,
    joints: "-1,231;37,176;86,243;19,147;-257,14",
  },
  {
    // Recoiling from a clang.
    characterIds: IDS,
    actionStateIds: [0x52, 0x53],
    poseFrame: 1,
    joints: "-173,409;-180,410;-81,507;-173,342;-352,65",
  },
];
