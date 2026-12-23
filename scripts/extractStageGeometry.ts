/**
 * Reads each stage's collision geometry, blast zone and camera bounds out of a
 * game ROM and writes src/stageData.ts. Layouts follow ssb-decomp-re
 * (mp/mptypes.h, mp/mpcollision.c, lb/lbreloc.c).
 *
 *   npx tsx scripts/extractStageGeometry.ts <us.z64> [<j> <remix> ...]
 *
 * The first ROM is the one written out; the others are compared against it and
 * their differences printed. --json dumps every ROM's stages instead.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

/** dMPCollisionGroundFileInfos: relocData file ids in stage id order. */
export const FILE_IDS = {
  us: [
    259, 262, 261, 257, 265, 263, 255, 264, 260, 256, 258, 267, 270, 269, 268,
    295, 266,
  ],
  jp: [
    234, 237, 236, 232, 240, 238, 230, 239, 235, 231, 233, 242, 245, 244, 243,
    270, 241,
  ],
};
const RELOC_TABLE = { us: 0x1ac870, jp: 0x1acaf0 };

/** Race to the Finish is a bonus stage. */
const SKIPPED = new Set([0x0f]);

/**
 * Collision groups (yakumono ids) that stage code moves or switches on and off
 * (mpCollisionSetYakumonoOnID/OffID/PosID in gr/grcommon), on top of the ones
 * the stage file animates.
 */
const CODE_MOVED: Partial<Record<number, readonly number[]>> = {
  0x01: [1], // Sector Z: Arwing
  0x05: [1, 2, 3], // Yoshi's Island: clouds
  0x07: [3], // Saffron City: gate
  0x08: [1, 2], // Mushroom Kingdom: scales
};

const LINE_KINDS = ["floor", "ceil", "rwall", "lwall"] as const;

/** Byte order, converted in memory only. */
function toBigEndian(rom: Buffer): Buffer {
  const head = rom.readUInt32BE(0);
  if (head === 0x80371240) return rom;
  const out = Buffer.from(rom);
  if (head === 0x37804012) return out.swap16();
  if (head === 0x40123780) return out.swap32();
  throw new Error("not an N64 ROM");
}

function vpk0(data: Buffer): Buffer {
  if (data.toString("latin1", 0, 4) !== "vpk0") throw new Error("not vpk0");
  const out = Buffer.alloc(data.readUInt32BE(4));
  let pos = 64;
  const bits = (n: number): number => {
    let v = 0;
    for (let i = 0; i < n; i++, pos++) {
      v = v * 2 + ((data[pos >> 3]! >> (7 - (pos & 7))) & 1);
    }
    return v;
  };
  type Tree = number | [Tree, Tree];
  const tree = (): Tree => {
    const stack: Tree[] = [];
    for (;;) {
      if (bits(1)) {
        if (stack.length < 2) return stack[0] ?? 0;
        const right = stack.pop()!;
        stack.push([stack.pop()!, right]);
      } else stack.push(bits(8));
    }
  };
  const method = bits(8);
  const offsets = tree();
  const lengths = tree();
  const read = (t: Tree): number => {
    while (typeof t !== "number") t = t[bits(1)]!;
    return bits(t);
  };
  let n = 0;
  while (n < out.length) {
    if (!bits(1)) {
      out[n++] = bits(8);
      continue;
    }
    let distance: number;
    if (method) {
      const v = read(offsets);
      distance = v < 3 ? (read(offsets) << 2) + v - 7 : (v << 2) - 8;
    } else distance = read(offsets);
    for (let left = read(lengths); left > 0 && n < out.length; left--, n++) {
      out[n] = out[n - distance]!;
    }
  }
  return out;
}

interface Pointer {
  file: number;
  offset: number;
}

interface RelocFile {
  data: Buffer;
  pointers: Map<number, Pointer>;
}

export class Rom {
  private readonly rom: Buffer;
  private readonly table: number;
  private readonly base: number;
  private readonly files = new Map<number, RelocFile>();
  readonly region: "us" | "jp";

  constructor(path: string) {
    this.rom = toBigEndian(readFileSync(path));
    this.region = this.rom[0x3e] === 0x4a ? "jp" : "us";
    this.table = RELOC_TABLE[this.region];
    // The file data starts right after the table, whose offsets only ascend.
    let count = 0;
    for (let previous = 0; ; count++) {
      const offset =
        this.rom.readUInt32BE(this.table + 12 * count) & 0x7fffffff;
      if (offset < previous || offset > this.rom.length) break;
      previous = offset;
    }
    this.base = this.table + 12 * count;
  }

  file(id: number): RelocFile {
    const cached = this.files.get(id);
    if (cached) return cached;
    const entry = this.table + 12 * id;
    const compressed = this.rom.readUInt32BE(entry) >>> 31;
    const start = this.base + (this.rom.readUInt32BE(entry) & 0x7fffffff);
    let internal = this.rom.readUInt16BE(entry + 4);
    const packedSize = this.rom.readUInt16BE(entry + 6) * 4;
    let external = this.rom.readUInt16BE(entry + 8);
    const size = this.rom.readUInt16BE(entry + 10) * 4;
    const raw = this.rom.subarray(
      start,
      start + (compressed ? packedSize : size),
    );
    const data = compressed ? vpk0(raw) : raw;
    const pointers = new Map<number, Pointer>();
    while (internal !== 0xffff) {
      const at = internal * 4;
      internal = data.readUInt16BE(at);
      pointers.set(at, { file: id, offset: data.readUInt16BE(at + 2) * 4 });
    }
    // External pointers name their file in a list after the file's data.
    for (let ids = start + packedSize; external !== 0xffff; ids += 2) {
      const at = external * 4;
      external = data.readUInt16BE(at);
      pointers.set(at, {
        file: this.rom.readUInt16BE(ids),
        offset: data.readUInt16BE(at + 2) * 4,
      });
    }
    const result = { data, pointers };
    this.files.set(id, result);
    return result;
  }

  follow({ file, offset }: Pointer): Pointer | undefined {
    return this.file(file).pointers.get(offset);
  }

  /** The offset of MPGroundData in a stage's file: (file id, offset) pairs in ovl2. */
  headerOffset(stageId: number): number {
    const ids = FILE_IDS[this.region];
    for (let at = 0; at + 8 * ids.length < this.table; at += 4) {
      if (ids.every((id, i) => this.rom.readUInt32BE(at + 8 * i) === id)) {
        return this.rom.readUInt32BE(at + 8 * stageId + 4);
      }
    }
    throw new Error("stage file table not found");
  }
}

export interface ExtractedLine {
  kind: (typeof LINE_KINDS)[number];
  group: number;
  moving: boolean;
  /** x, y, vertex flags. */
  points: [number, number, number][];
}

export interface ExtractedStage {
  id: number;
  /** top, bottom, right, left. */
  blastZone: [number, number, number, number];
  cameraBounds: [number, number, number, number];
  lines: ExtractedLine[];
}

export function extractStage(rom: Rom, id: number): ExtractedStage {
  const file = FILE_IDS[rom.region][id]!;
  const header = rom.headerOffset(id);
  const { data } = rom.file(file);
  const at = (offset: number): Pointer => ({ file, offset: header + offset });
  const shorts = (offset: number): [number, number, number, number] => [
    data.readInt16BE(header + offset),
    data.readInt16BE(header + offset + 2),
    data.readInt16BE(header + offset + 4),
    data.readInt16BE(header + offset + 6),
  ];

  // Groups the collision layer (gr_desc[1]) animates, by DObj index.
  const animated = new Set<number>();
  const descs = rom.follow(at(0x10));
  const joints = rom.follow(at(0x14));
  if (descs && joints) {
    const { data: bytes } = rom.file(descs.file);
    for (let i = 0; bytes.readInt32BE(descs.offset + 44 * i) !== 18; i++) {
      if (rom.follow({ file: joints.file, offset: joints.offset + 4 * i })) {
        animated.add(i);
      }
    }
  }
  const moved = new Set([...animated, ...(CODE_MOVED[id] ?? [])]);

  const geometry = rom.follow(at(0x40))!;
  const geo = rom.file(geometry.file).data;
  const array = (field: number): [Buffer, number] => {
    const p = rom.follow({
      file: geometry.file,
      offset: geometry.offset + field,
    })!;
    return [rom.file(p.file).data, p.offset];
  };
  const [vertices, verticesAt] = array(4);
  const [vertexIds, vertexIdsAt] = array(8);
  const [links, linksAt] = array(12);
  const [infos, infosAt] = array(16);

  const lines: ExtractedLine[] = [];
  const groups = geo.readUInt16BE(geometry.offset);
  for (let g = 0; g < groups; g++) {
    const info = infosAt + 18 * g;
    const group = infos.readUInt16BE(info);
    LINE_KINDS.forEach((kind, k) => {
      const first = infos.readUInt16BE(info + 2 + 4 * k);
      const count = infos.readUInt16BE(info + 4 + 4 * k);
      for (let line = first; line < first + count; line++) {
        const start = links.readUInt16BE(linksAt + 4 * line);
        const length = links.readUInt16BE(linksAt + 4 * line + 2);
        const points: [number, number, number][] = [];
        for (let v = start; v < start + length; v++) {
          const o =
            verticesAt + 6 * vertexIds.readUInt16BE(vertexIdsAt + 2 * v);
          points.push([
            vertices.readInt16BE(o),
            vertices.readInt16BE(o + 2),
            vertices.readUInt16BE(o + 4),
          ]);
        }
        lines.push({ kind, group, moving: moved.has(group), points });
      }
    });
  }
  // map_bound_*: the blast zone.
  return { id, blastZone: shorts(0x74), cameraBounds: shorts(0x6c), lines };
}

export function extractAll(path: string): ExtractedStage[] {
  const rom = new Rom(path);
  return FILE_IDS[rom.region]
    .map((_, id) => id)
    .filter((id) => !SKIPPED.has(id))
    .map((id) => extractStage(rom, id));
}

const NAMES = [
  "Peach's Castle",
  "Sector Z",
  "Kongo Jungle",
  "Planet Zebes",
  "Hyrule Castle",
  "Yoshi's Island",
  "Dream Land",
  "Saffron City",
  "Mushroom Kingdom",
  "Dream Land beta 1",
  "Dream Land beta 2",
  "How to Play",
  "Mini Yoshi's Island",
  "Meta Crystal",
  "Duel Zone",
  "Race to the Finish",
  "Final Destination",
];

/** src/stageData.ts, with only the lines that stay put for the whole match. */
function stageDataSource(stages: ExtractedStage[]): string {
  const entries = stages.map(({ id, blastZone, cameraBounds, lines }) => {
    const fixed = lines
      .filter((line) => !line.moving)
      .map(({ kind, points }) => JSON.stringify({ kind, points }));
    return `// ${NAMES[id]}
${id}: {
  blastZone: ${JSON.stringify(blastZone)},
  cameraBounds: ${JSON.stringify(cameraBounds)},
  lines: [${fixed.join(",")}],
},`;
  });
  return `// Generated by scripts/extractStageGeometry.ts. Do not edit.

export type StageLineKind = "floor" | "ceil" | "rwall" | "lwall";

export interface StageLine {
  readonly kind: StageLineKind;
  /** x, y, vertex flags. */
  readonly points: readonly (readonly [number, number, number])[];
}

export interface StageData {
  /** top, bottom, right, left. */
  readonly blastZone: readonly [number, number, number, number];
  readonly cameraBounds: readonly [number, number, number, number];
  /** Fixed collision only: nothing that moves, appears or disappears. */
  readonly lines: readonly StageLine[];
}

export const STAGE_DATA: Partial<Record<number, StageData>> = {
${entries.join("\n")}
};
`;
}

function main(args: string[]): void {
  const json = args.includes("--json");
  const paths = args.filter((arg) => arg !== "--json");
  if (paths.length === 0) {
    console.error("usage: extractStageGeometry.ts [--json] <us.z64> [...]");
    process.exitCode = 1;
    return;
  }
  const extracted = paths.map((path) => ({
    name: basename(path),
    stages: extractAll(path),
  }));
  if (json) {
    console.log(JSON.stringify(extracted));
    return;
  }
  const [first, ...others] = extracted;
  for (const other of others) {
    const differing = first!.stages.filter(
      (stage, i) => JSON.stringify(stage) !== JSON.stringify(other.stages[i]),
    );
    console.log(
      `${other.name}: ${differing.length ? `differs on stages ${differing.map((s) => s.id).join(", ")}` : "identical"}`,
    );
  }
  for (const { id, lines } of first!.stages) {
    const moving = lines.filter((line) => line.moving);
    if (moving.length) {
      const groups = [...new Set(moving.map((line) => line.group))];
      console.log(
        `${NAMES[id]}: left out ${moving.length} moving lines (groups ${groups.join(", ")})`,
      );
    }
  }
  writeFileSync(
    new URL("../src/stageData.ts", import.meta.url),
    stageDataSource(first!.stages),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
