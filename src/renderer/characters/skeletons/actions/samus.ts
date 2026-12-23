// Samus's poses for the ledge, grabs, throws, being held and specials (see ../actionSkeletons.ts).
import type { ActionSkeleton } from "../actionSkeletons.js";

/** Samus, then the Smash Remix versions of the same fighter. */
const IDS = [0x03, 0x11, 0x24, 0x33];

const SAMUS_JOINTS =
  "pelvis,neck,head_top,face_front,l_shoulder,l_elbow,l_hand,l_hand_tip,r_shoulder,r_hand,r_hand_tip,l_hip,l_knee,l_foot,l_toe,r_hip,r_knee,r_foot,r_toe";

export const SAMUS_ACTIONS: readonly ActionSkeleton[] = [
  {
    // Hanging from the ledge: catching it and waiting. The hands are on the stage's corner.
    characterIds: IDS,
    actionStateIds: [0x54, 0x55],
    poseFrame: 30,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,0,397;0,0,0,489;1,0,-2,527;1,0,44,438;1,-1,20,526;4,-1,37,647;5,-1,51,752;6,-1,107,756;1,1,-65,420;8,1,-96,303;9,1,75,326;0,-1,0,362;11,-1,-2,212;12,-1,-111,66;13,-1,-72,-29;0,1,-30,324;15,1,14,170;16,1,-46,-7;17,1,-6,-63",
  },
  {
    // Grab, while the grab box is out.
    characterIds: IDS,
    actionStateIds: [0xa6],
    frames: [21, 39],
    poseFrame: 24,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,63,266;0,0,122,376;1,0,138,421;1,0,150,313;1,-1,30,380;4,-1,-62,315;5,-1,-86,221;6,-1,-93,163;1,1,162,327;8,1,247,244;9,1,421,214;0,-1,47,190;11,-1,196,129;12,-1,43,26;13,-1,20,51;0,1,47,190;15,1,58,41;16,1,-129,32;17,1,-115,62",
  },
  {
    // Holding a grabbed fighter.
    characterIds: IDS,
    actionStateIds: [0xa7, 0xa8],
    poseFrame: 11,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,63,266;0,0,122,376;1,0,138,421;1,0,150,313;1,-1,29,380;4,-1,-62,315;5,-1,-86,221;6,-1,-94,163;1,1,162,327;8,1,248,244;9,1,422,218;0,-1,46,190;11,-1,198,136;12,-1,52,19;13,-1,28,43;0,1,46,190;15,1,62,43;16,1,-124,35;17,1,-114,66",
  },
  {
    // Being held by another fighter, who decides where. The same whoever holds.
    characterIds: IDS,
    actionStateIds: [0xab, 0xac],
    poseFrame: 4,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,0,412;0,0,-28,533;1,0,-51,576;1,0,37,512;1,-1,-48,499;4,-1,-90,436;5,-1,2,410;6,-1,26,386;1,1,-48,499;8,1,-125,407;9,1,-177,252;0,-1,-33,342;11,-1,-45,183;12,-1,-227,125;13,-1,-197,23;0,1,-33,342;15,1,-10,183;16,1,-110,21;17,1,-37,-2",
  },
  {
    // Forward throw, the whole of it.
    characterIds: IDS,
    actionStateIds: [0xa9],
    poseFrame: 15,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,80,405;0,0,81,525;1,0,79,573;1,0,130,477;1,-1,-7,494;4,-1,-83,399;5,-1,-55,404;6,-1,-61,378;1,1,136,494;8,1,248,449;9,1,415,395;0,-1,64,329;11,-1,157,198;12,-1,80,25;13,-1,56,47;0,1,64,329;15,1,-17,191;16,1,-115,29;17,1,-151,52",
  },
  {
    // Back throw, the whole of it.
    characterIds: IDS,
    actionStateIds: [0xaa],
    poseFrame: 15,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,-70,405;0,0,-48,521;1,0,-26,561;1,0,-103,505;1,-1,23,460;4,-1,50,363;5,-1,110,307;6,-1,124,252;1,1,-148,512;8,1,-219,414;9,1,-349,299;0,-1,-87,329;11,-1,25,214;12,-1,81,35;13,-1,57,57;0,1,-87,329;15,1,-45,194;16,1,-115,21;17,1,-152,41",
  },
  {
    // Charge Shot, charging.
    characterIds: IDS,
    actionStateIds: [0xdf],
    poseFrame: 30,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,-138,298;0,0,-140,417;1,0,-142,465;1,0,-92,370;1,-1,-189,387;4,-1,-100,311;5,-1,-40,313;6,-1,0,283;1,1,-138,387;8,1,-78,280;9,1,96,284;0,-1,-154,221;11,-1,3,199;12,-1,75,22;13,-1,181,0;0,1,-154,221;15,1,-62,93;16,1,-235,21;17,1,-164,-1",
  },
  {
    // Charge Shot, firing: the shot leaves on the first frame.
    characterIds: IDS,
    actionStateIds: [0xe0, 0xe2],
    frames: [1, 20],
    poseFrame: 1,
    counterOffset: 1,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,-138,300;0,0,-140,420;1,0,-142,468;1,0,-92,373;1,-1,-189,389;4,-1,-98,316;5,-1,-40,323;6,-1,0,296;1,1,-138,389;8,1,-74,285;9,1,100,292;0,-1,-154,224;11,-1,2,199;12,-1,74,22;13,-1,180,0;0,1,-154,224;15,1,-63,95;16,1,-235,21;17,1,-163,-1",
  },
  {
    // Screw Attack from the ground.
    characterIds: IDS,
    actionStateIds: [0xe3],
    frames: [5, 34],
    poseFrame: 20,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,54,187;0,0,9,69;1,0,0,22;1,0,-28,127;1,-1,40,93;4,-1,-47,179;5,-1,-58,175;6,-1,-47,203;1,1,40,93;8,1,-78,118;9,1,-104,84;0,-1,56,265;11,-1,-16,121;12,-1,-1,311;13,-1,-107,289;0,1,56,265;15,1,-15,120;16,1,-8,311;17,1,-80,305",
  },
  {
    // Screw Attack from the air.
    characterIds: IDS,
    actionStateIds: [0xe4],
    frames: [5, 32],
    poseFrame: 20,
    jointNames: SAMUS_JOINTS,
    joints:
      "-1,0,54,187;0,0,9,69;1,0,0,22;1,0,-28,127;1,-1,40,93;4,-1,-47,179;5,-1,-58,175;6,-1,-47,203;1,1,40,93;8,1,-78,118;9,1,-104,84;0,-1,56,265;11,-1,-16,121;12,-1,-1,311;13,-1,-107,289;0,1,56,265;15,1,-15,120;16,1,-8,311;17,1,-80,305",
  },
];
