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

const GIGA_BOWSER_TRUE_HEIGHT = 1316;

interface GigaBowserPalette {
  body: string;
  snout: string;
  shell: string;
  rim: string;
  spike: string;
  hair: string;
  band: string;
  eyeGlow: string;
  eyeYellow: string;
  dark: string;
  outline: string;
  outlineWidth: number;
}

function drawGigaBowserAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: GigaBowserPalette,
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
  const bodyUp =
    actionStateId === 0xaa
      ? worldUp
      : bodyAxis.length > 70 * u
        ? bodyAxis.dir
        : worldUp;
  const bodyRight = perpPt(bodyUp);
  const rawHeadLook = subPt(faceFront, head);
  const rawNeckLook = subPt(faceFront, neck);
  const headLook = lenPt(rawHeadLook) > 40 * u ? rawHeadLook : rawNeckLook;
  const tVec = subPt(tailTip, tail1);
  const headProj = dotPt(headLook, bodyRight);
  const tailProj = dotPt(tVec, bodyRight);
  const bodyFwdSign =
    Math.abs(headProj) >= 65 * u
      ? headProj >= 0
        ? 1
        : -1
      : Math.abs(tailProj) >= 40 * u
        ? tailProj <= 0
          ? 1
          : -1
        : dotPt(worldFwd, bodyRight) >= 0
          ? 1
          : -1;
  const bodyFwd = mulPt(bodyRight, bodyFwdSign);

  const headLen = lenPt(headLook);
  const headFwd = headLen > 45 * u ? normPt(headLook, bodyFwd) : bodyFwd;
  const rawHeadPerp = perpPt(headFwd);
  const neckToHead = subPt(head, neck);
  const nhProj = dotPt(rawHeadPerp, neckToHead);
  const headUp =
    Math.abs(nhProj) >= 35 * u
      ? nhProj >= 0
        ? rawHeadPerp
        : mulPt(rawHeadPerp, -1)
      : dotPt(rawHeadPerp, bodyUp) >= 0
        ? rawHeadPerp
        : mulPt(rawHeadPerp, -1);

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
      pal.spike,
      pal.outline,
      pal.outlineWidth,
    );
  };

  if (
    actionStateId === 0x5d ||
    actionStateId === 0xde ||
    actionStateId === 0xdf
  ) {
    // Curled jagged dark carapace shell (ledge-fast / Whirling Fortress ground & air)
    const sc = midPt(pelvis, chest);
    const up = worldUp;
    const fwd = worldFwd;
    const rx = 470 * u;
    const ry = 335 * u;
    const topC = basisPt(sc, fwd, up, 0, 32 * u);
    const botC = basisPt(sc, fwd, up, 0, -78 * u);

    const angles = [-2.58, -2.06, -1.57, -1.08, -0.56];
    for (const a of angles) {
      const sd = { x: Math.cos(a) * fwd.x, y: Math.sin(a) };
      const sb = {
        x: topC.x + sd.x * (rx * 0.7),
        y: topC.y + sd.y * (ry * 0.7),
      };
      drawSpike(sb, normPt(sd, up), 270 * u, 82 * u);
    }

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
    drawPoly(
      ctx,
      [
        basisPt(sc, fwd, up, -rx * 0.98, 12 * u),
        basisPt(sc, fwd, up, -rx * 0.55, -90 * u),
        basisPt(sc, fwd, up, rx * 0.55, -90 * u),
        basisPt(sc, fwd, up, rx * 0.98, 12 * u),
        basisPt(sc, fwd, up, rx * 0.9, 86 * u),
        basisPt(sc, fwd, up, rx * 0.48, -8 * u),
        basisPt(sc, fwd, up, -rx * 0.48, -8 * u),
        basisPt(sc, fwd, up, -rx * 0.9, 86 * u),
      ],
      pal.rim,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      botC,
      rx * 0.76,
      205 * u,
      fwd,
      pal.snout,
      pal.outline,
      pal.outlineWidth,
    );
    if (actionStateId === 0xdf || actionStateId === 0x5d) {
      if (actionStateId === 0xdf) {
        for (const sx of [-98, 98]) {
          drawEllipse(
            ctx,
            sc.x + sx * u,
            sc.y + 74 * u,
            46 * u,
            50 * u,
            pal.eyeYellow,
            pal.outline,
            pal.outlineWidth,
          );
          drawEllipse(
            ctx,
            sc.x + sx * u,
            sc.y + 76 * u,
            24 * u,
            28 * u,
            pal.eyeGlow,
          );
          drawPoly(
            ctx,
            [
              { x: sc.x + (sx - 54) * u, y: sc.y + (sx < 0 ? 22 : 46) * u },
              { x: sc.x + (sx + 54) * u, y: sc.y + (sx < 0 ? 46 : 22) * u },
              { x: sc.x + (sx + 50) * u, y: sc.y + (sx < 0 ? 74 : 50) * u },
              { x: sc.x + (sx - 50) * u, y: sc.y + (sx < 0 ? 50 : 74) * u },
            ],
            pal.hair,
            pal.outline,
            pal.outlineWidth,
          );
        }
      }
      for (const sx of [-365, 365]) {
        drawEllipse(
          ctx,
          sc.x + sx * u,
          sc.y + 68 * u,
          86 * u,
          72 * u,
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
    const rx = actionStateId === 0xda ? 480 * u : 420 * u;
    const ry = actionStateId === 0xda ? 330 * u : 300 * u;

    const angles = [2.42, 1.98, 1.57, 1.16, 0.72];
    for (const a of angles) {
      const sd = { x: Math.cos(a) * fwd.x, y: Math.sin(a) };
      const sb = {
        x: sc.x + sd.x * (rx * 0.7),
        y: sc.y + sd.y * (ry * 0.7),
      };
      drawSpike(sb, normPt(sd, mulPt(up, -1)), 260 * u, 78 * u);
    }

    drawOrientedEllipse(
      ctx,
      basisPt(sc, fwd, up, 0, -48 * u),
      rx,
      ry,
      fwd,
      pal.shell,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(sc, fwd, up, -rx * 0.94, 0),
        basisPt(sc, fwd, up, -rx * 0.56, 108 * u),
        basisPt(sc, fwd, up, rx * 0.56, 108 * u),
        basisPt(sc, fwd, up, rx * 0.94, 0),
        basisPt(sc, fwd, up, rx * 0.86, -64 * u),
        basisPt(sc, fwd, up, rx * 0.45, 32 * u),
        basisPt(sc, fwd, up, -rx * 0.45, 32 * u),
        basisPt(sc, fwd, up, -rx * 0.86, -64 * u),
      ],
      pal.rim,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(sc, fwd, up, 0, 134 * u),
      rx * 0.74,
      165 * u,
      fwd,
      pal.snout,
      pal.outline,
      pal.outlineWidth,
    );
    if (actionStateId === 0xda) {
      drawOrientedLimb(
        ctx,
        basisPt(sc, fwd, up, -305 * u, 132 * u),
        basisPt(sc, fwd, up, 305 * u, 132 * u),
        68 * u,
        68 * u,
        pal.body,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        basisPt(sc, fwd, up, -225 * u, 132 * u),
        basisPt(sc, fwd, up, -135 * u, 132 * u),
        74 * u,
        74 * u,
        pal.band,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        basisPt(sc, fwd, up, 135 * u, 132 * u),
        basisPt(sc, fwd, up, 225 * u, 132 * u),
        74 * u,
        74 * u,
        pal.band,
        pal.outline,
        pal.outlineWidth,
      );
    }
    return;
  }

  if (actionStateId === 0xe0 || actionStateId === 0xe2) {
    // Bowser Bomb back/carapace view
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
        98 * u,
        82 * u,
        pal.body,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        elb,
        hand,
        82 * u,
        74 * u,
        pal.body,
        pal.outline,
        pal.outlineWidth,
      );
      const ax = boneBasis(elb, hand);
      const cc = addPt(hand, mulPt(ax.dir, -30 * u));
      drawOrientedLimb(
        ctx,
        addPt(cc, mulPt(ax.dir, -32 * u)),
        addPt(cc, mulPt(ax.dir, 26 * u)),
        90 * u,
        90 * u,
        pal.band,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedEllipse(
        ctx,
        midPt(hand, tip),
        98 * u,
        78 * u,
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
        128 * u,
        102 * u,
        pal.body,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedEllipse(
        ctx,
        foot,
        130 * u,
        92 * u,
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
    drawPoly(
      ctx,
      [
        basisPt(sc, worldFwd, worldUp, -165 * u, 400 * u),
        basisPt(sc, worldFwd, worldUp, -55 * u, 650 * u),
        basisPt(sc, worldFwd, worldUp, 15 * u, 540 * u),
        basisPt(sc, worldFwd, worldUp, 88 * u, 640 * u),
        basisPt(sc, worldFwd, worldUp, 165 * u, 395 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(
      ctx,
      sc.x,
      sc.y,
      465 * u,
      520 * u,
      pal.rim,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(
      ctx,
      sc.x,
      sc.y,
      405 * u,
      458 * u,
      pal.shell,
      pal.outline,
      pal.outlineWidth,
    );
    for (const [dx, dy] of [
      [-215, -170],
      [215, -170],
      [0, -265],
      [0, 0],
      [-215, 170],
      [215, 170],
      [0, 265],
    ] as const) {
      const sp = basisPt(sc, worldFwd, worldUp, dx * u, dy * u);
      drawEllipse(
        ctx,
        sp.x,
        sp.y,
        76 * u,
        82 * u,
        pal.spike,
        pal.outline,
        pal.outlineWidth,
      );
    }
    return;
  }

  if (actionStateId === 0xe1) {
    // Bowser Bomb landing splat
    const sc = midPt(pelvis, chest);
    const leftTip = { x: sc.x - 840 * u, y: oy - 130 * u };
    const rightTip = { x: sc.x + 840 * u, y: oy - 130 * u };
    drawOrientedLimb(
      ctx,
      sc,
      leftTip,
      130 * u,
      74 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      sc,
      rightTip,
      130 * u,
      74 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    for (const sx of [-440, -210, 0, 210, 440]) {
      const sb = basisPt(sc, worldFwd, worldUp, sx * u, 165 * u);
      const sd = normPt({ x: sx * 0.25, y: -200 }, worldUp);
      drawSpike(sb, sd, 240 * u, 84 * u);
    }
    drawEllipse(
      ctx,
      sc.x,
      oy - 255 * u,
      650 * u,
      215 * u,
      pal.shell,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: sc.x - 690 * u, y: oy - 180 * u },
        { x: sc.x + 690 * u, y: oy - 180 * u },
        { x: sc.x + 620 * u, y: oy - 90 * u },
        { x: sc.x - 620 * u, y: oy - 90 * u },
      ],
      pal.rim,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(
      ctx,
      sc.x,
      oy - 80 * u,
      560 * u,
      85 * u,
      pal.snout,
      pal.outline,
      pal.outlineWidth,
    );
    return;
  }

  // --- Standard pose-driven drawing ---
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
      132 * u,
      104 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
      mulPt(bodyUp, -1),
    );
    drawEllipse(ctx, knee.x, knee.y, 96 * u, 96 * u, pal.body);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      104 * u,
      88 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    const fv = subPt(toe, foot);
    const fl = lenPt(fv);
    const footDir = fl > 25 * u ? normPt(fv, bodyFwd) : bodyFwd;
    const fLen = Math.max(150 * u, Math.min(265 * u, fl + 55 * u));
    const heel = addPt(foot, mulPt(footDir, -95 * u));
    const tip = addPt(foot, mulPt(footDir, fLen));
    const n = perpPt(footDir);
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(n, -80 * u)),
        addPt(tip, mulPt(n, -66 * u)),
        addPt(tip, mulPt(n, 74 * u)),
        addPt(heel, mulPt(n, 84 * u)),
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
      98 * u,
      82 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 80 * u, 80 * u, pal.body);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      82 * u,
      74 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    const armAxis = boneBasis(elb, hand, bodyFwd);
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const clawDir = tipLen > 14 * u ? normPt(tipVec, armAxis.dir) : armAxis.dir;
    const clawCenter = addPt(
      hand,
      mulPt(clawDir, Math.min(tipLen * 0.45, 68 * u)),
    );
    drawOrientedEllipse(
      ctx,
      clawCenter,
      Math.max(106 * u, Math.min(160 * u, 80 * u + tipLen * 0.25)),
      84 * u,
      clawDir,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    const cuffCenter = addPt(hand, mulPt(armAxis.dir, -30 * u));
    drawOrientedLimb(
      ctx,
      addPt(cuffCenter, mulPt(armAxis.dir, -32 * u)),
      addPt(cuffCenter, mulPt(armAxis.dir, 26 * u)),
      90 * u,
      90 * u,
      pal.band,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTailAndShell = () => {
    const tAnchor = midPt(pelvis, tail1);
    const rawTail = subPt(tailTip, tAnchor);
    const tLen = Math.max(350 * u, lenPt(rawTail));
    const tDir =
      lenPt(rawTail) > 24 * u
        ? normPt(rawTail, mulPt(bodyFwd, -1))
        : mulPt(bodyFwd, -1);
    const tN = perpPt(tDir);
    const tEnd = addPt(tAnchor, mulPt(tDir, tLen));
    drawPoly(
      ctx,
      [
        addPt(tAnchor, mulPt(tN, -146 * u)),
        tEnd,
        addPt(tAnchor, mulPt(tN, 146 * u)),
      ],
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );

    if (actionStateId === 0xaa) {
      const sCenter = basisPt(
        midPt(pelvis, chest),
        worldFwd,
        worldUp,
        0,
        96 * u,
      );
      for (const a of [-2.4, -1.9, -1.25, -0.75]) {
        const sd = { x: Math.cos(a), y: Math.sin(a) };
        drawSpike(
          { x: sCenter.x + sd.x * 310 * u, y: sCenter.y + sd.y * 225 * u },
          normPt(sd, worldUp),
          225 * u,
          74 * u,
        );
      }
      drawEllipse(
        ctx,
        sCenter.x,
        sCenter.y,
        420 * u,
        310 * u,
        pal.shell,
        pal.outline,
        pal.outlineWidth,
      );
      drawPoly(
        ctx,
        [
          { x: sCenter.x - 405 * u, y: sCenter.y + 80 * u },
          { x: sCenter.x + 405 * u, y: sCenter.y + 80 * u },
          { x: sCenter.x + 365 * u, y: sCenter.y + 155 * u },
          { x: sCenter.x - 365 * u, y: sCenter.y + 155 * u },
        ],
        pal.rim,
        pal.outline,
        pal.outlineWidth,
      );
      return;
    }

    // 4 huge jagged spikes towering off carapace
    const torsoMid = midPt(pelvis, chest);
    const sCenter = basisPt(torsoMid, bodyFwd, bodyUp, -198 * u, 52 * u);
    const sAxisUp = normPt(
      addPt(mulPt(bodyUp, 0.78), mulPt(bodyFwd, -0.62)),
      bodyUp,
    );
    const sAxisBack = normPt(
      addPt(mulPt(bodyFwd, -0.78), mulPt(bodyUp, -0.62)),
      mulPt(bodyFwd, -1),
    );
    const spikes: Array<[number, number, number, number]> = [
      [-260, -85, -550, -90],
      [-240, 140, -455, 355],
      [-40, 290, -140, 585],
      [135, 295, 210, 580],
    ];
    for (const [bx, by, tx, ty] of spikes) {
      const sb = basisPt(sCenter, bodyFwd, bodyUp, bx * u, by * u);
      const st = basisPt(sCenter, bodyFwd, bodyUp, tx * u, ty * u);
      const sd = normPt(subPt(st, sb), sAxisBack);
      const sn = perpPt(sd);
      drawPoly(
        ctx,
        [addPt(sb, mulPt(sn, -76 * u)), st, addPt(sb, mulPt(sn, 76 * u))],
        pal.spike,
        pal.outline,
        pal.outlineWidth,
      );
    }

    drawOrientedEllipse(
      ctx,
      sCenter,
      368 * u,
      308 * u,
      sAxisUp,
      pal.shell,
      pal.outline,
      pal.outlineWidth,
    );

    drawPoly(
      ctx,
      [
        basisPt(pelvis, bodyFwd, bodyUp, -230 * u, -80 * u),
        basisPt(chest, bodyFwd, bodyUp, -215 * u, 225 * u),
        basisPt(chest, bodyFwd, bodyUp, -20 * u, 330 * u),
        basisPt(chest, bodyFwd, bodyUp, 52 * u, 255 * u),
        basisPt(chest, bodyFwd, bodyUp, -152 * u, 142 * u),
        basisPt(pelvis, bodyFwd, bodyUp, -162 * u, -135 * u),
      ],
      pal.rim,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const torsoMid = midPt(pelvis, chest);
    const tc = basisPt(torsoMid, bodyFwd, bodyUp, 18 * u, 22 * u);
    drawOrientedEllipse(
      ctx,
      tc,
      352 * u,
      316 * u,
      bodyUp,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(chest, bodyFwd, bodyUp, 16 * u, 250 * u),
        basisPt(chest, bodyFwd, bodyUp, 86 * u, 224 * u),
        basisPt(chest, bodyFwd, bodyUp, 206 * u, 74 * u),
        basisPt(chest, bodyFwd, bodyUp, 134 * u, 50 * u),
      ],
      pal.band,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawHead = () => {
    // Wild jagged crimson mane soaring behind head
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -88 * u, 365 * u),
        basisPt(head, headFwd, headUp, -208 * u, 210 * u),
        basisPt(head, headFwd, headUp, -388 * u, 155 * u),
        basisPt(head, headFwd, headUp, -238 * u, 8 * u),
        basisPt(head, headFwd, headUp, 118 * u, 112 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 26 * u, 14 * u),
      244 * u,
      208 * u,
      headFwd,
      pal.shell,
      pal.outline,
      pal.outlineWidth,
    );
    const snoutLen = Math.max(230 * u, Math.min(340 * u, headLen + 25 * u));
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -82 * u, -18 * u),
        basisPt(head, headFwd, headUp, 88 * u, 90 * u),
        basisPt(head, headFwd, headUp, snoutLen + 38 * u, 68 * u),
        basisPt(head, headFwd, headUp, snoutLen + 62 * u, -24 * u),
        basisPt(head, headFwd, headUp, snoutLen - 8 * u, -118 * u),
        basisPt(head, headFwd, headUp, 24 * u, -160 * u),
        basisPt(head, headFwd, headUp, -78 * u, -118 * u),
      ],
      pal.snout,
      pal.outline,
      pal.outlineWidth,
    );
    // Fierce glowing yellow/red eye + dark brow + nostril
    const ec = basisPt(head, headFwd, headUp, 142 * u, 18 * u);
    drawOrientedEllipse(
      ctx,
      ec,
      46 * u,
      54 * u,
      headUp,
      pal.eyeYellow,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(ec, headFwd, headUp, 14 * u, -4 * u),
      24 * u,
      30 * u,
      headUp,
      pal.eyeGlow,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 56 * u, 98 * u),
        basisPt(head, headFwd, headUp, 212 * u, 42 * u),
        basisPt(head, headFwd, headUp, 200 * u, 4 * u),
        basisPt(head, headFwd, headUp, 46 * u, 62 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, snoutLen + 14 * u, 12 * u),
      16 * u,
      22 * u,
      headFwd,
      pal.dark,
    );
    // Huge jagged upward-swept pale horn
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -148 * u, 65 * u),
        basisPt(head, headFwd, headUp, -160 * u, 360 * u),
        basisPt(head, headFwd, headUp, 28 * u, 45 * u),
      ],
      pal.spike,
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
 * GIGA BOWSER (0x35): Colossal dark-shelled monstrous Bowser with sweeping
 * pale jagged spikes, huge horns, fiery crimson mane, dark cuffs, and thick tail.
 */
export function drawGigaBowserPolygons(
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

  const baseBody = isMountain ? "#64748b" : isAutumn ? "#92400e" : "#977853";
  const baseSnout = isMountain ? "#cbd5e1" : isAutumn ? "#e5d58e" : "#d6df8e";
  const baseShell = isMountain ? "#1e1b4b" : isAutumn ? "#292524" : "#064e3b";
  const baseRim = isMountain ? "#cbd5e1" : isAutumn ? "#d6d3d1" : "#cbd5e1";
  const baseSpike = isMountain ? "#e2e8f0" : isAutumn ? "#fef08a" : "#dee794";
  const baseHair = isMountain ? "#ec4899" : isAutumn ? "#b91c1c" : "#b91c1c";
  const baseBand = isMountain ? "#020617" : isAutumn ? "#1c1917" : "#0f172a";
  const baseOutline = isMountain
    ? "rgba(2, 6, 23, 0.9)"
    : isAutumn
      ? "rgba(28, 25, 23, 0.9)"
      : "rgba(0, 0, 0, 0.72)";

  let bodyColor = resolveColor(baseBody, isOpponent);
  let snoutColor = resolveColor(baseSnout, isOpponent);
  let shellColor = resolveColor(baseShell, isOpponent);
  let rimColor = resolveColor(baseRim, isOpponent);
  let spikeColor = resolveColor(baseSpike, isOpponent);
  let hairColor = resolveColor(baseHair, isOpponent);
  let bandColor = resolveColor(baseBand, isOpponent);
  const eyeGlow = resolveColor("#ef4444", isOpponent);
  const eyeYellow = resolveColor("#facc15", isOpponent);
  const darkColor = resolveColor("#0f172a", isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    shellColor = resolveColor(`hsl(${hue}, 65%, 24%)`, isOpponent);
    hairColor = resolveColor(`hsl(${(hue + 30) % 360}, 90%, 48%)`, isOpponent);
    spikeColor = resolveColor(`hsl(${(hue + 60) % 360}, 85%, 75%)`, isOpponent);
  } else if (isRoll) {
    bodyColor = resolveColor(baseBody, isOpponent, 0.45);
    snoutColor = resolveColor(baseSnout, isOpponent, 0.45);
    shellColor = resolveColor(baseShell, isOpponent, 0.45);
    rimColor = resolveColor(baseRim, isOpponent, 0.45);
    spikeColor = resolveColor(baseSpike, isOpponent, 0.45);
    hairColor = resolveColor(baseHair, isOpponent, 0.45);
    bandColor = resolveColor(baseBand, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    GIGA_BOWSER_TRUE_HEIGHT,
    0x35,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawGigaBowserAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        body: bodyColor,
        snout: snoutColor,
        shell: shellColor,
        rim: rimColor,
        spike: spikeColor,
        hair: hairColor,
        band: bandColor,
        eyeGlow,
        eyeYellow,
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
      172 * u * xs,
      138 * u,
      boneBasis(hip, knee).dir,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    const fFront = Math.max(toe.x * dir, (foot.x + dir * 130 * u) * dir) * dir;
    const fBack = Math.min((foot.x - dir * 142 * u) * dir, toe.x * dir) * dir;
    drawPoly(
      ctx,
      [
        { x: fBack, y: y - 4 * u },
        { x: fFront + dir * 32 * u, y: y - 4 * u },
        { x: fFront - dir * 48 * u, y: y - 132 * u },
        { x: fBack + dir * 30 * u, y: y - 142 * u },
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
      102 * u * xs,
      86 * u * xs,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      86 * u * xs,
      78 * u * xs,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      { x: (hand.x + tip.x) / 2, y: (hand.y + tip.y) / 2 },
      108 * u * xs,
      86 * u,
      boneBasis(hand, tip).dir,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    const armAxis = boneBasis(elb, hand);
    const cuffCenter = addPt(hand, mulPt(armAxis.dir, -30 * u));
    drawOrientedLimb(
      ctx,
      addPt(cuffCenter, mulPt(armAxis.dir, -28 * u)),
      addPt(cuffCenter, mulPt(armAxis.dir, 26 * u)),
      92 * u * xs,
      92 * u * xs,
      bandColor,
      outlineColor,
      outlineWidth,
    );
  };

  const drawTailAndShell = () => {
    // Huge tapered beast tail tucked seamlessly behind shell base
    const endTip = offsetPt(rig, tail2, -238, -36);
    drawPoly(
      ctx,
      [
        offsetPt(rig, tailTip, 130, 68),
        endTip,
        offsetPt(rig, tail1, 146, -158),
      ],
      bodyColor,
      outlineColor,
      outlineWidth,
    );

    // 4 huge jagged spikes towering off carapace
    const sCenter = offsetPt(rig, pelvis, -158, 178);
    const spikes: Array<[number, number, number, number]> = [
      [-280, -32, -552, 64],
      [-216, 174, -412, 424],
      [-32, 316, -98, 598],
      [148, 300, 224, 594],
    ];
    for (const [bx, by, tx, ty] of spikes) {
      drawPoly(
        ctx,
        [
          offsetPt(rig, sCenter, bx - 64, by - 26),
          offsetPt(rig, sCenter, tx, ty),
          offsetPt(rig, sCenter, bx + 78, by + 42),
        ],
        spikeColor,
        outlineColor,
        outlineWidth,
      );
    }

    // Colossal dark carapace
    drawEllipse(
      ctx,
      sCenter.x,
      sCenter.y,
      368 * u * xs,
      308 * u,
      shellColor,
      outlineColor,
      outlineWidth,
      -0.68 * dir,
    );

    // Curved grey-white armored shell rim tucked snugly along torso
    drawPoly(
      ctx,
      [
        offsetPt(rig, tailTip, 16, 12),
        offsetPt(rig, chest, -238, 250),
        offsetPt(rig, chest, -24, 412),
        offsetPt(rig, chest, 56, 336),
        offsetPt(rig, chest, -158, 174),
        offsetPt(rig, tailTip, 72, -56),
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
      // Massive hunched torso + dark spiked neck collar
      drawEllipse(
        ctx,
        chest.x - dir * 32 * u,
        chest.y - 46 * u,
        356 * u * xs,
        318 * u,
        bodyColor,
        outlineColor,
        outlineWidth,
        -0.36 * dir,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, chest, 24, 342),
          offsetPt(rig, chest, 94, 316),
          offsetPt(rig, chest, 214, 152),
          offsetPt(rig, chest, 146, 128),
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

  // Wild jagged crimson mane soaring behind head
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -84, 536),
      offsetPt(rig, head, -206, 376),
      offsetPt(rig, head, -386, 326),
      offsetPt(rig, head, -236, 174),
      offsetPt(rig, head, 128, 284),
    ],
    hairColor,
    outlineColor,
    outlineWidth,
  );

  // Dark monstrous head crest
  drawEllipse(
    ctx,
    head.x + dir * 24 * u,
    head.y - 178 * u,
    244 * u * xs,
    208 * u,
    shellColor,
    outlineColor,
    outlineWidth,
    0.16 * dir,
  );

  // Heavy jutting jaw & snout
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, -12, 84),
      offsetPt(rig, faceFront, 18, 266),
      offsetPt(rig, faceFront, 184, 296),
      offsetPt(rig, faceFront, 206, 202),
      offsetPt(rig, faceFront, 148, 108),
      offsetPt(rig, faceFront, 16, 24),
      offsetPt(rig, neck, -76, -34),
    ],
    snoutColor,
    outlineColor,
    outlineWidth,
  );

  // Fierce glowing yellow/red eye + dark jagged brow + nostril
  if (rig.absDir > 0.15) {
    drawEllipse(
      ctx,
      head.x + dir * 136 * u,
      head.y - 166 * u,
      46 * u * xs,
      54 * u,
      eyeYellow,
      outlineColor,
      outlineWidth,
      -0.3 * dir,
    );
    drawEllipse(
      ctx,
      head.x + dir * 148 * u,
      head.y - 160 * u,
      24 * u * xs,
      30 * u,
      eyeGlow,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 52, 260),
        offsetPt(rig, head, 212, 202),
        offsetPt(rig, head, 198, 162),
        offsetPt(rig, head, 44, 220),
      ],
      hairColor,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      faceFront.x + dir * 150 * u,
      faceFront.y - 208 * u,
      16 * u * xs,
      22 * u,
      darkColor,
    );
  }

  // Huge jagged upward-swept pale horn
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -148, 232),
      offsetPt(rig, head, -162, 526),
      offsetPt(rig, head, 26, 212),
    ],
    spikeColor,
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
