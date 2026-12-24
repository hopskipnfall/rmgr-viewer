import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "./common.js";
import { drawCharacterStateAuras, resolveColor } from "./common.js";
import {
  addPt,
  basisPt,
  boneBasis,
  dotPt,
  drawEllipse,
  drawOrderedSides,
  drawOrientedEllipse,
  drawOrientedLimb,
  drawPoly,
  jointPt,
  lenPt,
  makeJointRig,
  midPt,
  mulPt,
  normPt,
  offsetPt,
  perpPt,
  subPt,
  worldPt,
  type JointPoint,
} from "../original/jointDraw.js";

const BOWSER_TRUE_HEIGHT = 642;

interface BowserPalette {
  body: string;
  belly: string;
  shell: string;
  rim: string;
  horn: string;
  hair: string;
  band: string;
  eyeRed: string;
  dark: string;
  outline: string;
  outlineWidth: number;
}

function drawBowserAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: BowserPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  const pelvis = j(0);
  const chest = j(2);
  const neck = j(3);
  const head = j(4);
  const faceFront = j(5);
  const lSh = j(6);
  const lElb = j(7);
  const lHand = j(8);
  const lTip = j(9);
  const rSh = j(10);
  const rElb = j(11);
  const rHand = j(12);
  const rTip = j(13);
  const tail1 = j(14);
  const tailTip = j(16);
  const lHip = j(17);
  const lKnee = j(18);
  const lFoot = j(19);
  const lToe = j(20);
  const rHip = j(21);
  const rKnee = j(22);
  const rFoot = j(23);
  const rToe = j(24);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const bodyAxis = boneBasis(pelvis, chest, worldUp);
  // In bthrow (0xaa) Bowser crouches facing the camera, so pelvis->chest foreshortens vertically;
  // keep torso upright toward worldUp so the shell sits on his back instead of flipping upside down.
  const bodyUp =
    actionStateId === 0xaa
      ? worldUp
      : bodyAxis.length > 35 * u
        ? bodyAxis.dir
        : worldUp;
  const bodyRight = perpPt(bodyUp);
  const rawHeadLook = subPt(faceFront, head);
  const rawNeckLook = subPt(faceFront, neck);
  const headLook = lenPt(rawHeadLook) > 20 * u ? rawHeadLook : rawNeckLook;
  const tVec = subPt(tailTip, tail1);
  const headProj = dotPt(headLook, bodyRight);
  const tailProj = dotPt(tVec, bodyRight);
  const bodyFwdSign =
    Math.abs(headProj) >= 35 * u
      ? headProj >= 0
        ? 1
        : -1
      : Math.abs(tailProj) >= 20 * u
        ? tailProj <= 0
          ? 1
          : -1
        : dotPt(worldFwd, bodyRight) >= 0
          ? 1
          : -1;
  const bodyFwd = mulPt(bodyRight, bodyFwdSign);

  const headLen = lenPt(headLook);
  const headFwd = headLen > 24 * u ? normPt(headLook, bodyFwd) : bodyFwd;
  const rawHeadPerp = perpPt(headFwd);
  const neckToHead = subPt(head, neck);
  const nhProj = dotPt(rawHeadPerp, neckToHead);
  const headUp =
    Math.abs(nhProj) >= 18 * u
      ? nhProj >= 0
        ? rawHeadPerp
        : mulPt(rawHeadPerp, -1)
      : dotPt(rawHeadPerp, bodyUp) >= 0
        ? rawHeadPerp
        : mulPt(rawHeadPerp, -1);

  // --- Special shell-curl & Bowser Bomb poses ---
  const drawSpike = (
    base: JointPoint,
    spikeDir: JointPoint,
    len: number,
    halfBase: number,
  ) => {
    const n = perpPt(spikeDir);
    drawPoly(
      ctx,
      [
        addPt(base, mulPt(n, -halfBase)),
        addPt(base, mulPt(spikeDir, len)),
        addPt(base, mulPt(n, halfBase)),
      ],
      pal.horn,
      pal.outline,
      pal.outlineWidth,
    );
  };

  if (
    actionStateId === 0x5d ||
    actionStateId === 0xde ||
    actionStateId === 0xdf
  ) {
    // Curled spiked shell (ledge-fast / Whirling Fortress ground & air)
    const sc = midPt(pelvis, chest);
    const up = worldUp;
    const fwd = worldFwd;
    const rx = 250 * u;
    const ry = 175 * u;
    const topC = basisPt(sc, fwd, up, 0, 18 * u);
    const botC = basisPt(sc, fwd, up, 0, -40 * u);

    // 5 radiating shell spikes across the dome
    const angles = [-2.55, -2.05, -1.57, -1.08, -0.58];
    for (const a of angles) {
      const sd = { x: Math.cos(a) * fwd.x, y: Math.sin(a) };
      const sb = {
        x: topC.x + sd.x * (rx * 0.72),
        y: topC.y + sd.y * (ry * 0.72),
      };
      drawSpike(sb, normPt(sd, up), 108 * u, 42 * u);
    }

    // Green carapace dome
    drawOrientedEllipse(
      ctx,
      topC,
      rx,
      ry,
      fwd,
      pal.shell,
      pal.outline,
      pal.outlineWidth,
    );
    // Cream lower rim band
    drawPoly(
      ctx,
      [
        basisPt(sc, fwd, up, -rx * 0.98, 6 * u),
        basisPt(sc, fwd, up, -rx * 0.55, -48 * u),
        basisPt(sc, fwd, up, rx * 0.55, -48 * u),
        basisPt(sc, fwd, up, rx * 0.98, 6 * u),
        basisPt(sc, fwd, up, rx * 0.9, 44 * u),
        basisPt(sc, fwd, up, rx * 0.48, -4 * u),
        basisPt(sc, fwd, up, -rx * 0.48, -4 * u),
        basisPt(sc, fwd, up, -rx * 0.9, 44 * u),
      ],
      pal.rim,
      pal.outline,
      pal.outlineWidth,
    );
    // Yellow belly underside peeking below rim
    drawOrientedEllipse(
      ctx,
      botC,
      rx * 0.78,
      108 * u,
      fwd,
      pal.belly,
      pal.outline,
      pal.outlineWidth,
    );
    // Tucked armored arms/cuffs on sides for whirling-fortress-air / ledge-fast
    if (actionStateId === 0xdf || actionStateId === 0x5d) {
      const brow = actionStateId === 0xdf;
      if (brow) {
        // Fierce peeking eyes inside shell opening
        for (const sx of [-52, 52]) {
          drawEllipse(
            ctx,
            sc.x + sx * u,
            sc.y + 38 * u,
            24 * u,
            26 * u,
            pal.rim,
            pal.outline,
            pal.outlineWidth,
          );
          drawEllipse(
            ctx,
            sc.x + sx * u,
            sc.y + 40 * u,
            11 * u,
            13 * u,
            pal.eyeRed,
          );
          drawPoly(
            ctx,
            [
              { x: sc.x + (sx - 28) * u, y: sc.y + (sx < 0 ? 12 : 24) * u },
              { x: sc.x + (sx + 28) * u, y: sc.y + (sx < 0 ? 24 : 12) * u },
              { x: sc.x + (sx + 26) * u, y: sc.y + (sx < 0 ? 38 : 26) * u },
              { x: sc.x + (sx - 26) * u, y: sc.y + (sx < 0 ? 26 : 38) * u },
            ],
            pal.hair,
            pal.outline,
            pal.outlineWidth,
          );
        }
      }
      for (const sx of [-195, 195]) {
        drawEllipse(
          ctx,
          sc.x + sx * u,
          sc.y + 34 * u,
          44 * u,
          36 * u,
          pal.band,
          pal.outline,
          pal.outlineWidth,
        );
      }
    }
    return;
  }

  if (actionStateId === 0xd5 || actionStateId === 0xda) {
    // Inverted curled shell (dair & landing-dair)
    const sc = midPt(pelvis, chest);
    const up = worldUp;
    const fwd = worldFwd;
    const rx = actionStateId === 0xda ? 258 * u : 225 * u;
    const ry = actionStateId === 0xda ? 172 * u : 162 * u;

    // Bottom spikes fanning downward
    const angles = [2.42, 1.98, 1.57, 1.16, 0.72];
    for (const a of angles) {
      const sd = { x: Math.cos(a) * fwd.x, y: Math.sin(a) };
      const sb = {
        x: sc.x + sd.x * (rx * 0.7),
        y: sc.y + sd.y * (ry * 0.7),
      };
      drawSpike(sb, normPt(sd, mulPt(up, -1)), 104 * u, 40 * u);
    }

    // Green underside carapace
    drawOrientedEllipse(
      ctx,
      basisPt(sc, fwd, up, 0, -24 * u),
      rx,
      ry,
      fwd,
      pal.shell,
      pal.outline,
      pal.outlineWidth,
    );
    // Cream rim wrapping upper half snugly
    drawPoly(
      ctx,
      [
        basisPt(sc, fwd, up, -rx * 0.94, 0),
        basisPt(sc, fwd, up, -rx * 0.56, 56 * u),
        basisPt(sc, fwd, up, rx * 0.56, 56 * u),
        basisPt(sc, fwd, up, rx * 0.94, 0),
        basisPt(sc, fwd, up, rx * 0.86, -34 * u),
        basisPt(sc, fwd, up, rx * 0.45, 16 * u),
        basisPt(sc, fwd, up, -rx * 0.45, 16 * u),
        basisPt(sc, fwd, up, -rx * 0.86, -34 * u),
      ],
      pal.rim,
      pal.outline,
      pal.outlineWidth,
    );
    // Tucked belly dome visible on top
    drawOrientedEllipse(
      ctx,
      basisPt(sc, fwd, up, 0, 72 * u),
      rx * 0.74,
      86 * u,
      fwd,
      pal.belly,
      pal.outline,
      pal.outlineWidth,
    );
    // Arms crossed over top on landing-dair
    if (actionStateId === 0xda) {
      drawOrientedLimb(
        ctx,
        basisPt(sc, fwd, up, -165 * u, 70 * u),
        basisPt(sc, fwd, up, 165 * u, 70 * u),
        34 * u,
        34 * u,
        pal.body,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        basisPt(sc, fwd, up, -120 * u, 70 * u),
        basisPt(sc, fwd, up, -70 * u, 70 * u),
        38 * u,
        38 * u,
        pal.band,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        basisPt(sc, fwd, up, 70 * u, 70 * u),
        basisPt(sc, fwd, up, 120 * u, 70 * u),
        38 * u,
        38 * u,
        pal.band,
        pal.outline,
        pal.outlineWidth,
      );
    }
    return;
  }

  if (actionStateId === 0xe0 || actionStateId === 0xe2) {
    // Bowser Bomb rise/drop: back/carapace view with arms raised up & mane peeking
    const sc = midPt(pelvis, chest);
    const drawBombArm = (
      sh: JointPoint,
      elb: JointPoint,
      hand: JointPoint,
      tip: JointPoint,
    ) => {
      drawOrientedLimb(
        ctx,
        sh,
        elb,
        52 * u,
        44 * u,
        pal.body,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        elb,
        hand,
        44 * u,
        40 * u,
        pal.body,
        pal.outline,
        pal.outlineWidth,
      );
      const ax = boneBasis(elb, hand);
      const cc = addPt(hand, mulPt(ax.dir, -16 * u));
      drawOrientedLimb(
        ctx,
        addPt(cc, mulPt(ax.dir, -18 * u)),
        addPt(cc, mulPt(ax.dir, 14 * u)),
        48 * u,
        48 * u,
        pal.band,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedEllipse(
        ctx,
        midPt(hand, tip),
        52 * u,
        42 * u,
        boneBasis(hand, tip).dir,
        pal.body,
        pal.outline,
        pal.outlineWidth,
      );
    };
    const drawBombLeg = (
      hip: JointPoint,
      knee: JointPoint,
      foot: JointPoint,
    ) => {
      drawOrientedLimb(
        ctx,
        hip,
        knee,
        66 * u,
        54 * u,
        pal.body,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedEllipse(
        ctx,
        foot,
        68 * u,
        48 * u,
        worldFwd,
        pal.body,
        pal.outline,
        pal.outlineWidth,
      );
    };
    drawBombLeg(lHip, lKnee, lFoot);
    drawBombLeg(rHip, rKnee, rFoot);
    drawBombArm(lSh, lElb, lHand, lTip);
    drawBombArm(rSh, rElb, rHand, rTip);
    // Mane peeking over top edge of shell
    drawPoly(
      ctx,
      [
        basisPt(sc, worldFwd, worldUp, -80 * u, 210 * u),
        basisPt(sc, worldFwd, worldUp, -24 * u, 330 * u),
        basisPt(sc, worldFwd, worldUp, 12 * u, 285 * u),
        basisPt(sc, worldFwd, worldUp, 44 * u, 325 * u),
        basisPt(sc, worldFwd, worldUp, 86 * u, 205 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    // Cream outer rim oval
    drawEllipse(
      ctx,
      sc.x,
      sc.y,
      245 * u,
      280 * u,
      pal.rim,
      pal.outline,
      pal.outlineWidth,
    );
    // Large green carapace dome facing viewer
    drawEllipse(
      ctx,
      sc.x,
      sc.y,
      212 * u,
      246 * u,
      pal.shell,
      pal.outline,
      pal.outlineWidth,
    );
    // Bold shell spikes arranged symmetrically on carapace back
    for (const [dx, dy] of [
      [-115, -90],
      [115, -90],
      [0, -140],
      [0, 0],
      [-115, 90],
      [115, 90],
      [0, 140],
    ] as const) {
      const sp = basisPt(sc, worldFwd, worldUp, dx * u, dy * u);
      drawEllipse(
        ctx,
        sp.x,
        sp.y,
        38 * u,
        42 * u,
        pal.horn,
        pal.outline,
        pal.outlineWidth,
      );
    }
    return;
  }

  if (actionStateId === 0xe1) {
    // Bowser Bomb landing splat: wide flattened shell with splayed limbs
    const sc = midPt(pelvis, chest);
    const leftTip = { x: sc.x - 420 * u, y: oy - 65 * u };
    const rightTip = { x: sc.x + 420 * u, y: oy - 65 * u };
    drawOrientedLimb(
      ctx,
      sc,
      leftTip,
      65 * u,
      38 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      sc,
      rightTip,
      65 * u,
      38 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    // Huge flattened spikes across wide shell top
    for (const sx of [-230, -110, 0, 110, 230]) {
      const sb = basisPt(sc, worldFwd, worldUp, sx * u, 88 * u);
      const sd = normPt({ x: sx * 0.25, y: -100 }, worldUp);
      drawSpike(sb, sd, 95 * u, 44 * u);
    }
    drawEllipse(
      ctx,
      sc.x,
      oy - 135 * u,
      340 * u,
      115 * u,
      pal.shell,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: sc.x - 360 * u, y: oy - 95 * u },
        { x: sc.x + 360 * u, y: oy - 95 * u },
        { x: sc.x + 325 * u, y: oy - 48 * u },
        { x: sc.x - 325 * u, y: oy - 48 * u },
      ],
      pal.rim,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(
      ctx,
      sc.x,
      oy - 42 * u,
      295 * u,
      44 * u,
      pal.belly,
      pal.outline,
      pal.outlineWidth,
    );
    return;
  }

  // --- Standard pose-driven drawing for attacks, ledge-hang, grabs, throws, fire-breath ---
  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    const hipRoot = midPt(pelvis, hip);
    drawOrientedLimb(
      ctx,
      hipRoot,
      knee,
      68 * u,
      54 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
      mulPt(bodyUp, -1),
    );
    drawEllipse(ctx, knee.x, knee.y, 50 * u, 50 * u, pal.body);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      54 * u,
      46 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    const fv = subPt(toe, foot);
    const fl = lenPt(fv);
    const footDir = fl > 14 * u ? normPt(fv, bodyFwd) : bodyFwd;
    const fLen = Math.max(76 * u, Math.min(138 * u, fl + 30 * u));
    const heel = addPt(foot, mulPt(footDir, -48 * u));
    const tip = addPt(foot, mulPt(footDir, fLen));
    const n = perpPt(footDir);
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(n, -42 * u)),
        addPt(tip, mulPt(n, -34 * u)),
        addPt(tip, mulPt(n, 38 * u)),
        addPt(heel, mulPt(n, 44 * u)),
      ],
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawArm = (
    sh: JointPoint,
    elb: JointPoint,
    hand: JointPoint,
    tip: JointPoint,
  ) => {
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      52 * u,
      44 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 43 * u, 43 * u, pal.body);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      44 * u,
      40 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    const armAxis = boneBasis(elb, hand, bodyFwd);
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const clawDir = tipLen > 8 * u ? normPt(tipVec, armAxis.dir) : armAxis.dir;
    const clawCenter = addPt(
      hand,
      mulPt(clawDir, Math.min(tipLen * 0.45, 34 * u)),
    );
    drawOrientedEllipse(
      ctx,
      clawCenter,
      Math.max(54 * u, Math.min(82 * u, 42 * u + tipLen * 0.25)),
      44 * u,
      clawDir,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    // Bold black spiked wrist cuff
    const cuffCenter = addPt(hand, mulPt(armAxis.dir, -16 * u));
    drawOrientedLimb(
      ctx,
      addPt(cuffCenter, mulPt(armAxis.dir, -18 * u)),
      addPt(cuffCenter, mulPt(armAxis.dir, 14 * u)),
      48 * u,
      48 * u,
      pal.band,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTailAndShell = () => {
    const tAnchor = midPt(pelvis, tail1);
    const rawTail = subPt(tailTip, tAnchor);
    const tLen = Math.max(185 * u, lenPt(rawTail));
    const tDir =
      lenPt(rawTail) > 12 * u
        ? normPt(rawTail, mulPt(bodyFwd, -1))
        : mulPt(bodyFwd, -1);
    const tN = perpPt(tDir);
    const tEnd = addPt(tAnchor, mulPt(tDir, tLen));
    drawPoly(
      ctx,
      [
        addPt(tAnchor, mulPt(tN, -76 * u)),
        tEnd,
        addPt(tAnchor, mulPt(tN, 76 * u)),
      ],
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );

    if (actionStateId === 0xaa) {
      // Back throw crouch faces the camera with shell crowning his back
      const sCenter = basisPt(
        midPt(pelvis, chest),
        worldFwd,
        worldUp,
        0,
        52 * u,
      );
      for (const a of [-2.4, -1.9, -1.25, -0.75]) {
        const sd = { x: Math.cos(a), y: Math.sin(a) };
        drawSpike(
          { x: sCenter.x + sd.x * 165 * u, y: sCenter.y + sd.y * 120 * u },
          normPt(sd, worldUp),
          96 * u,
          38 * u,
        );
      }
      drawEllipse(
        ctx,
        sCenter.x,
        sCenter.y,
        225 * u,
        165 * u,
        pal.shell,
        pal.outline,
        pal.outlineWidth,
      );
      drawPoly(
        ctx,
        [
          { x: sCenter.x - 215 * u, y: sCenter.y + 42 * u },
          { x: sCenter.x + 215 * u, y: sCenter.y + 42 * u },
          { x: sCenter.x + 195 * u, y: sCenter.y + 82 * u },
          { x: sCenter.x - 195 * u, y: sCenter.y + 82 * u },
        ],
        pal.rim,
        pal.outline,
        pal.outlineWidth,
      );
      return;
    }

    // Shell anchored firmly to the back of pelvis->chest
    const torsoMid = midPt(pelvis, chest);
    const sCenter = basisPt(torsoMid, bodyFwd, bodyUp, -112 * u, 28 * u);
    const sAxisUp = normPt(
      addPt(mulPt(bodyUp, 0.78), mulPt(bodyFwd, -0.62)),
      bodyUp,
    );
    const sAxisBack = normPt(
      addPt(mulPt(bodyFwd, -0.78), mulPt(bodyUp, -0.62)),
      mulPt(bodyFwd, -1),
    );
    const spikes: Array<[number, number, number, number]> = [
      [-148, -50, -278, -68],
      [-136, 95, -248, 178],
      [-10, 178, -42, 308],
    ];
    for (const [bx, by, tx, ty] of spikes) {
      const sb = basisPt(sCenter, bodyFwd, bodyUp, bx * u, by * u);
      const st = basisPt(sCenter, bodyFwd, bodyUp, tx * u, ty * u);
      const sd = normPt(subPt(st, sb), sAxisBack);
      const sn = perpPt(sd);
      drawPoly(
        ctx,
        [addPt(sb, mulPt(sn, -44 * u)), st, addPt(sb, mulPt(sn, 44 * u))],
        pal.horn,
        pal.outline,
        pal.outlineWidth,
      );
    }

    drawOrientedEllipse(
      ctx,
      sCenter,
      198 * u,
      166 * u,
      sAxisUp,
      pal.shell,
      pal.outline,
      pal.outlineWidth,
    );

    // Clean curved cream shell rim tucked snugly against torso
    drawPoly(
      ctx,
      [
        basisPt(pelvis, bodyFwd, bodyUp, -125 * u, -42 * u),
        basisPt(chest, bodyFwd, bodyUp, -118 * u, 118 * u),
        basisPt(chest, bodyFwd, bodyUp, -12 * u, 168 * u),
        basisPt(chest, bodyFwd, bodyUp, 22 * u, 130 * u),
        basisPt(chest, bodyFwd, bodyUp, -84 * u, 74 * u),
        basisPt(pelvis, bodyFwd, bodyUp, -88 * u, -72 * u),
      ],
      pal.rim,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const torsoMid = midPt(pelvis, chest);
    const tc = basisPt(torsoMid, bodyFwd, bodyUp, 8 * u, 12 * u);
    drawOrientedEllipse(
      ctx,
      tc,
      188 * u,
      168 * u,
      bodyUp,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(tc, bodyFwd, bodyUp, 66 * u, -10 * u),
      118 * u,
      104 * u,
      bodyUp,
      pal.belly,
      pal.outline,
      pal.outlineWidth,
    );
    // Dark neck collar
    drawPoly(
      ctx,
      [
        basisPt(chest, bodyFwd, bodyUp, -8 * u, 128 * u),
        basisPt(chest, bodyFwd, bodyUp, 32 * u, 116 * u),
        basisPt(chest, bodyFwd, bodyUp, 98 * u, 42 * u),
        basisPt(chest, bodyFwd, bodyUp, 60 * u, 30 * u),
      ],
      pal.band,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawHead = () => {
    // Fiery crimson spiky mane swept back off crown
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -24 * u, 148 * u),
        basisPt(head, headFwd, headUp, -172 * u, 132 * u),
        basisPt(head, headFwd, headUp, -142 * u, 78 * u),
        basisPt(head, headFwd, headUp, -220 * u, 12 * u),
        basisPt(head, headFwd, headUp, -124 * u, -16 * u),
        basisPt(head, headFwd, headUp, 44 * u, 72 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    // Green head dome
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 14 * u, 8 * u),
      128 * u,
      108 * u,
      headFwd,
      pal.shell,
      pal.outline,
      pal.outlineWidth,
    );
    // Rounded-jaw cream-yellow snout
    const snoutLen = Math.max(122 * u, Math.min(185 * u, headLen + 14 * u));
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -48 * u, -12 * u),
        basisPt(head, headFwd, headUp, 48 * u, 46 * u),
        basisPt(head, headFwd, headUp, snoutLen + 20 * u, 36 * u),
        basisPt(head, headFwd, headUp, snoutLen + 36 * u, -14 * u),
        basisPt(head, headFwd, headUp, snoutLen, -62 * u),
        basisPt(head, headFwd, headUp, 14 * u, -86 * u),
        basisPt(head, headFwd, headUp, -42 * u, -62 * u),
      ],
      pal.belly,
      pal.outline,
      pal.outlineWidth,
    );
    // Fierce red eye + eyebrow + nostril
    const ec = basisPt(head, headFwd, headUp, 80 * u, 8 * u);
    drawOrientedEllipse(
      ctx,
      ec,
      24 * u,
      30 * u,
      headUp,
      pal.rim,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(ec, headFwd, headUp, 8 * u, -2 * u),
      11 * u,
      14 * u,
      headUp,
      pal.eyeRed,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 36 * u, 52 * u),
        basisPt(head, headFwd, headUp, 118 * u, 24 * u),
        basisPt(head, headFwd, headUp, 112 * u, 4 * u),
        basisPt(head, headFwd, headUp, 32 * u, 32 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, snoutLen + 8 * u, 6 * u),
      8 * u,
      11 * u,
      headFwd,
      pal.dark,
    );
    // Big curved front bull horn
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -64 * u, 32 * u),
        basisPt(head, headFwd, headUp, -52 * u, 162 * u),
        basisPt(head, headFwd, headUp, 18 * u, 42 * u),
      ],
      pal.horn,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const leftIsNear = !facingRight;
  const farArm = leftIsNear
    ? { sh: rSh, elb: rElb, hand: rHand, tip: rTip }
    : { sh: lSh, elb: lElb, hand: lHand, tip: lTip };
  const nearArm = leftIsNear
    ? { sh: lSh, elb: lElb, hand: lHand, tip: lTip }
    : { sh: rSh, elb: rElb, hand: rHand, tip: rTip };
  const farLeg = leftIsNear
    ? { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe }
    : { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe };
  const nearLeg = leftIsNear
    ? { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe }
    : { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe };

  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawTailAndShell();
  drawTorso();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawHead();
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
}

/**
 * BOWSER (0x34): Wide hunched Koopa King with spiked green shell, cream rim,
 * chunky yellow belly, curved horns, fiery red mane, spiked cuffs, and thick tail.
 */
export function drawBowserPolygons(
  ctx: CanvasRenderingContext2D,
  backgroundTheme: BackgroundTheme,
  x: number,
  y: number,
  _topY: number,
  centerY: number,
  halfWidth: number,
  heightPx: number,
  effectiveDir: number,
  _playerColor: string,
  state: CharacterAnimState,
  idleSkeleton?: CharacterSkeleton | null,
  worldUnit?: number,
  attackActionStateId?: number,
): void {
  const { taunting, inCombo, isRoll, isOpponent, actionFrameCounter } = state;
  ctx.save();
  const posX =
    inCombo && !taunting ? x + (actionFrameCounter % 2 === 0 ? 1.2 : -1.2) : x;
  const facingRight = effectiveDir >= 0;
  if (taunting) {
    const spinAngle = actionFrameCounter * 0.125 * (facingRight ? 1 : -1);
    ctx.translate(posX, centerY);
    ctx.rotate(spinAngle);
    ctx.translate(-posX, -centerY);
  }

  const isMountain = backgroundTheme === "mountain";
  const isAutumn = backgroundTheme === "autumn";

  const baseBody = isMountain ? "#94a3b8" : isAutumn ? "#f59e0b" : "#f3b629";
  const baseBelly = isMountain ? "#e2e8f0" : isAutumn ? "#fef3c7" : "#fff784";
  const baseShell = isMountain ? "#1e1b4b" : isAutumn ? "#365314" : "#15803d";
  const baseRim = isMountain ? "#f8fafc" : isAutumn ? "#fef3c7" : "#f8fafc";
  const baseHorn = isMountain ? "#e2e8f0" : isAutumn ? "#fef9c3" : "#f1f5f9";
  const baseHair = isMountain ? "#ec4899" : "#dc2626";
  const baseBand = isMountain ? "#0f172a" : isAutumn ? "#292524" : "#1e1b4b";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let bodyColor = resolveColor(baseBody, isOpponent);
  let bellyColor = resolveColor(baseBelly, isOpponent);
  let shellColor = resolveColor(baseShell, isOpponent);
  let rimColor = resolveColor(baseRim, isOpponent);
  let hornColor = resolveColor(baseHorn, isOpponent);
  let hairColor = resolveColor(baseHair, isOpponent);
  let bandColor = resolveColor(baseBand, isOpponent);
  const eyeRed = resolveColor("#dc2626", isOpponent);
  const darkColor = resolveColor("#18181b", isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    bodyColor = resolveColor(`hsl(${hue}, 80%, 55%)`, isOpponent);
    shellColor = resolveColor(
      `hsl(${(hue + 140) % 360}, 70%, 35%)`,
      isOpponent,
    );
    hairColor = resolveColor(`hsl(${(hue + 40) % 360}, 90%, 50%)`, isOpponent);
  } else if (isRoll) {
    bodyColor = resolveColor(baseBody, isOpponent, 0.45);
    bellyColor = resolveColor(baseBelly, isOpponent, 0.45);
    shellColor = resolveColor(baseShell, isOpponent, 0.45);
    rimColor = resolveColor(baseRim, isOpponent, 0.45);
    hornColor = resolveColor(baseHorn, isOpponent, 0.45);
    hairColor = resolveColor(baseHair, isOpponent, 0.45);
    bandColor = resolveColor(baseBand, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    BOWSER_TRUE_HEIGHT,
    0x34,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawBowserAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        body: bodyColor,
        belly: bellyColor,
        shell: shellColor,
        rim: rimColor,
        horn: hornColor,
        hair: hairColor,
        band: bandColor,
        eyeRed,
        dark: darkColor,
        outline: outlineColor,
        outlineWidth,
      },
    );
    drawCharacterStateAuras(
      ctx,
      posX,
      y,
      halfWidth,
      heightPx,
      effectiveDir,
      state,
    );
    ctx.restore();
    return;
  }
  const u = rig.unit;
  const xs = rig.xScale;
  const dir = rig.dir;

  const pelvis = jointPt(rig, 0);
  const chest = jointPt(rig, 2);
  const neck = jointPt(rig, 3);
  const head = jointPt(rig, 4);
  const faceFront = jointPt(rig, 5);
  const lSh = jointPt(rig, 6);
  const lElb = jointPt(rig, 7);
  const lHand = jointPt(rig, 8);
  const lTip = jointPt(rig, 9);
  const rSh = jointPt(rig, 10);
  const rElb = jointPt(rig, 11);
  const rHand = jointPt(rig, 12);
  const rTip = jointPt(rig, 13);
  const tail1 = jointPt(rig, 14);
  const tail2 = jointPt(rig, 15);
  const tailTip = jointPt(rig, 16);
  const lHip = jointPt(rig, 17);
  const lKnee = jointPt(rig, 18);
  const lFoot = jointPt(rig, 19);
  const lToe = jointPt(rig, 20);
  const rHip = jointPt(rig, 21);
  const rKnee = jointPt(rig, 22);
  const rFoot = jointPt(rig, 23);
  const rToe = jointPt(rig, 24);

  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    drawOrientedEllipse(
      ctx,
      { x: (hip.x + knee.x) / 2, y: (hip.y + knee.y) / 2 },
      92 * u * xs,
      72 * u,
      boneBasis(hip, knee).dir,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    const fFront = Math.max(toe.x * dir, (foot.x + dir * 75 * u) * dir) * dir;
    const fBack = Math.min((foot.x - dir * 72 * u) * dir, toe.x * dir) * dir;
    drawPoly(
      ctx,
      [
        { x: fBack, y: y - 4 * u },
        { x: fFront + dir * 22 * u, y: y - 4 * u },
        { x: fFront - dir * 18 * u, y: y - 64 * u },
        { x: fBack + dir * 14 * u, y: y - 70 * u },
      ],
      bodyColor,
      outlineColor,
      outlineWidth,
    );
  };

  const drawArm = (
    sh: JointPoint,
    elb: JointPoint,
    hand: JointPoint,
    tip: JointPoint,
  ) => {
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      54 * u * xs,
      46 * u * xs,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      46 * u * xs,
      42 * u * xs,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      { x: (hand.x + tip.x) / 2, y: (hand.y + tip.y) / 2 },
      56 * u * xs,
      44 * u,
      boneBasis(hand, tip).dir,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    // Bold black spiked wrist cuff
    const armAxis = boneBasis(elb, hand);
    const cuffCenter = addPt(hand, mulPt(armAxis.dir, -16 * u));
    drawOrientedLimb(
      ctx,
      addPt(cuffCenter, mulPt(armAxis.dir, -16 * u)),
      addPt(cuffCenter, mulPt(armAxis.dir, 14 * u)),
      48 * u * xs,
      48 * u * xs,
      bandColor,
      outlineColor,
      outlineWidth,
    );
  };

  const drawTailAndShell = () => {
    // Thick tapered Koopa tail tucked smoothly into rear hip
    const endTip = offsetPt(rig, tail2, -142, 4);
    drawPoly(
      ctx,
      [offsetPt(rig, tailTip, 56, 36), endTip, offsetPt(rig, tail1, 76, -82)],
      bodyColor,
      outlineColor,
      outlineWidth,
    );

    // 3 bold chunky conical shell spikes behind rim (clean at 60px!)
    const sCenter = offsetPt(rig, pelvis, -96, 102);
    const spikes: Array<[number, number, number, number]> = [
      [-172, -10, -280, 44],
      [-104, 128, -178, 250],
      [26, 178, 12, 304],
    ];
    for (const [bx, by, tx, ty] of spikes) {
      drawPoly(
        ctx,
        [
          offsetPt(rig, sCenter, bx - 44, by - 16),
          offsetPt(rig, sCenter, tx, ty),
          offsetPt(rig, sCenter, bx + 48, by + 30),
        ],
        hornColor,
        outlineColor,
        outlineWidth,
      );
    }

    // Green shell dome tilted along hunched back
    drawEllipse(
      ctx,
      sCenter.x,
      sCenter.y,
      202 * u * xs,
      166 * u,
      shellColor,
      outlineColor,
      outlineWidth,
      -0.68 * dir,
    );

    // Clean curved cream shell rim tucked snugly against torso
    drawPoly(
      ctx,
      [
        offsetPt(rig, tailTip, -22, 6),
        offsetPt(rig, chest, -138, 130),
        offsetPt(rig, chest, -18, 206),
        offsetPt(rig, chest, 22, 166),
        offsetPt(rig, chest, -98, 92),
        offsetPt(rig, tailTip, 18, -32),
      ],
      rimColor,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawArm(lSh, lElb, lHand, lTip);
      drawLeg(lHip, lKnee, lFoot, lToe);
    },
    () => {
      drawTailAndShell();
      // Wide hunched body + yellow belly front + dark neck collar
      drawEllipse(
        ctx,
        chest.x - dir * 18 * u,
        chest.y - 24 * u,
        194 * u * xs,
        176 * u,
        bodyColor,
        outlineColor,
        outlineWidth,
        -0.35 * dir,
      );
      drawEllipse(
        ctx,
        chest.x + dir * 70 * u,
        chest.y + 40 * u,
        114 * u * xs,
        118 * u,
        bellyColor,
        outlineColor,
        outlineWidth,
        -0.25 * dir,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, chest, 6, 174),
          offsetPt(rig, chest, 46, 158),
          offsetPt(rig, chest, 114, 72),
          offsetPt(rig, chest, 74, 58),
        ],
        bandColor,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      drawLeg(rHip, rKnee, rFoot, rToe);
      drawArm(rSh, rElb, rHand, rTip);
    },
  );

  // Fiery crimson spiky mane swept back off crown
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -16, 240),
      offsetPt(rig, head, -168, 224),
      offsetPt(rig, head, -138, 168),
      offsetPt(rig, head, -220, 96),
      offsetPt(rig, head, -128, 70),
      offsetPt(rig, head, 48, 162),
    ],
    hairColor,
    outlineColor,
    outlineWidth,
  );

  // Green head dome
  drawEllipse(
    ctx,
    head.x + dir * 14 * u,
    head.y - 98 * u,
    132 * u * xs,
    112 * u,
    shellColor,
    outlineColor,
    outlineWidth,
    0.15 * dir,
  );

  // Rounded-jaw cream-yellow snout
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, -10, 34),
      offsetPt(rig, faceFront, 12, 134),
      offsetPt(rig, faceFront, 108, 148),
      offsetPt(rig, faceFront, 126, 94),
      offsetPt(rig, faceFront, 92, 46),
      offsetPt(rig, faceFront, 8, 8),
      offsetPt(rig, neck, -32, -22),
    ],
    bellyColor,
    outlineColor,
    outlineWidth,
  );

  // Fierce red eye + bold red eyebrow + tiny nostril dot
  if (rig.absDir > 0.15) {
    drawEllipse(
      ctx,
      head.x + dir * 82 * u,
      head.y - 98 * u,
      24 * u * xs,
      30 * u,
      rimColor,
      outlineColor,
      outlineWidth,
      -0.3 * dir,
    );
    drawEllipse(
      ctx,
      head.x + dir * 90 * u,
      head.y - 94 * u,
      11 * u * xs,
      14 * u,
      eyeRed,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 38, 144),
        offsetPt(rig, head, 122, 114),
        offsetPt(rig, head, 114, 94),
        offsetPt(rig, head, 34, 124),
      ],
      hairColor,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      faceFront.x + dir * 96 * u,
      faceFront.y - 106 * u,
      8 * u * xs,
      11 * u,
      darkColor,
    );
  }

  // Big curved front bull horn
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -62, 118),
      offsetPt(rig, head, -54, 248),
      offsetPt(rig, head, 20, 128),
    ],
    hornColor,
    outlineColor,
    outlineWidth,
  );

  drawCharacterStateAuras(
    ctx,
    posX,
    y,
    halfWidth,
    heightPx,
    effectiveDir,
    state,
  );
  ctx.restore();
}
