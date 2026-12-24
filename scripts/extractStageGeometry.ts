/**
 * Reads each stage's collision geometry, blast zone and camera bounds out of a
 * game ROM and writes packages/smash-analysis/src/stageData.ts. Layouts follow ssb-decomp-re
 * (mp/mptypes.h, mp/mpcollision.c, lb/lbreloc.c).
 *
 *   npx tsx scripts/extractStageGeometry.ts <us.z64> <remix 2.0.1.z64> [<j> ...]
 *
 * The vanilla stages come from the first ROM and Remix's own battle stages from
 * the Remix ROM. Every other ROM's vanilla stages are compared against the
 * first ROM's and their differences printed. --json dumps them all instead.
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
 * the stage file animates. A Remix stage runs the code of the vanilla stage
 * named in Remix's function_table (Stages.asm); Remix's own hazard code
 * (Hazards.asm) creates objects and items but moves no collision group.
 */
const CODE_MOVED: Partial<Record<number, readonly number[]>> = {
  0x01: [1], // Sector Z: Arwing
  0x05: [1, 2, 3], // Yoshi's Island: clouds
  0x07: [3], // Saffron City: gate
  0x08: [1, 2], // Mushroom Kingdom: scales
  0x46: [1], // Corneria: runs Sector Z's code, Arwing
  0x71: [1], // Sector Z DL: Arwing
  0x73: [1, 2, 3], // Yoshi's Island DL: clouds
  0x75: [1], // Sector Z Omega: Arwing
  0x77: [1, 2, 3], // Yoshi's Island Omega: clouds
  0x7e: [1], // Venom: runs Sector Z's code, Arwing
  0x98: [1], // Sector Z Remix: Arwing
  0x9b: [1, 2], // Mushroom Kingdom Remix: scales
};

/** Remix's stage_file_table: (file id, header offset) pairs by stage id. */
const REMIX_STAGES = 0xd8;
/** class_table follows it, one byte per stage id; 0 is a battle stage. */
const BATTLE = 0;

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

  /**
   * Remix's own battle stages: where each one's MPGroundData is, and its name.
   * Undefined for a ROM without Remix's stage table.
   */
  remixStages(): (Pointer & { id: number; name: string })[] | undefined {
    const ids = FILE_IDS[this.region];
    const word = (at: number) => this.rom.readUInt32BE(at);
    // The vanilla pairs, then Deku Tree (stage 0x29) in file 0x874.
    let table = 0;
    for (; table + 9 * REMIX_STAGES < this.rom.length; table += 4) {
      if (
        word(table) === ids[0] &&
        word(table + 8 * 0x29) === 0x874 &&
        ids.every((id, i) => word(table + 8 * i) === id)
      ) {
        break;
      }
    }
    if (table + 9 * REMIX_STAGES >= this.rom.length) return undefined;

    // string_table: name pointers by stage id. The names are stored in id
    // order, 4-byte aligned, so the gaps between the first eight find it.
    const first = this.rom.indexOf("Deku Tree\0", 0, "latin1");
    const gaps = [0];
    for (let at = first; gaps.length < 8;) {
      at = (this.rom.indexOf(0, at) + 4) & ~3;
      gaps.push(at - first);
    }
    let strings = 0;
    while (!gaps.every((g, i) => word(strings + 4 * i) - word(strings) === g)) {
      strings += 4;
    }
    const name = (id: number): string => {
      const at = first + word(strings + 4 * (id - 0x29)) - word(strings);
      // 0x7f is the game font's omega.
      const raw = this.rom.toString("latin1", at, this.rom.indexOf(0, at));
      return raw.replace("\x7f", "Omega");
    };

    const classes = table + 8 * REMIX_STAGES;
    const stages = [];
    for (let id = 0x29; id < REMIX_STAGES; id++) {
      if (this.rom[classes + id] !== BATTLE) continue;
      stages.push({
        id,
        name: name(id),
        file: word(table + 8 * id),
        offset: word(table + 8 * id + 4),
      });
    }
    return stages;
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
  name: string;
  /** top, bottom, right, left. */
  blastZone: [number, number, number, number];
  cameraBounds: [number, number, number, number];
  lines: ExtractedLine[];
}

/** Reads one stage, given where its MPGroundData is. */
export function extractStage(
  rom: Rom,
  id: number,
  name: string,
  { file, offset: header }: Pointer,
): ExtractedStage {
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
  const blastZone = shorts(0x74);
  return { id, name, blastZone, cameraBounds: shorts(0x6c), lines };
}

/** The vanilla versus and single player stages. */
export function extractVanilla(rom: Rom): ExtractedStage[] {
  return FILE_IDS[rom.region].flatMap((file, id) =>
    SKIPPED.has(id)
      ? []
      : [
          extractStage(rom, id, NAMES[id]!, {
            file,
            offset: rom.headerOffset(id),
          }),
        ],
  );
}

export function extractRemix(rom: Rom): ExtractedStage[] | undefined {
  return rom
    .remixStages()
    ?.map((stage) => extractStage(rom, stage.id, stage.name, stage));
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

const hex = (id: number): string => `0x${id.toString(16).padStart(2, "0")}`;

/** One line as "f x,y x,y,flags": kind letter, then the vertices. */
function encodeLine({ kind, points }: ExtractedLine): string {
  const letter = { floor: "f", ceil: "c", rwall: "r", lwall: "l" }[kind];
  const vertex = ([x, y, flags]: [number, number, number]) =>
    flags ? `${x},${y},${flags}` : `${x},${y}`;
  return letter + points.map(vertex).join(" ");
}

const fixedGeometry = (stage: ExtractedStage): string =>
  stage.lines
    .filter((line) => !line.moving)
    .map(encodeLine)
    .join(";");

/** packages/smash-analysis/src/stageData.ts, with only the lines that stay put for the whole match. */
function stageDataSource(stages: ExtractedStage[]): string {
  // Variants often share geometry; each distinct one is written once.
  const geometries = new Map<string, number>();
  const rows = stages.map((stage) => {
    const geometry = fixedGeometry(stage);
    let index = geometries.get(geometry);
    if (index === undefined) {
      index = geometries.size;
      geometries.set(geometry, index);
    }
    const row = [...stage.blastZone, ...stage.cameraBounds, index];
    return `[${hex(stage.id)}, [${row.join(", ")}, ${JSON.stringify(stage.name)}]],`;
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

/** Lines separated by ";", each a kind letter then "x,y[,flags]" vertices. */
const GEOMETRY: readonly string[] = [
${[...geometries.keys()].map((g) => JSON.stringify(g)).join(",\n")},
];

/** Blast zone, camera bounds, an index into GEOMETRY, then the English name. */
type Row = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string,
];

const ROWS = new Map<number, Row>([
${rows.join("\n")}
]);

const KINDS: Record<string, StageLineKind> = {
  f: "floor",
  c: "ceil",
  r: "rwall",
  l: "lwall",
};

function decodeLine(line: string): StageLine {
  return {
    kind: KINDS[line[0]!]!,
    points: line
      .slice(1)
      .split(" ")
      .map((vertex) => {
        const [x, y, flags = 0] = vertex.split(",").map(Number);
        return [x!, y!, flags];
      }),
  };
}

export const STAGE_IDS: readonly number[] = [...ROWS.keys()];

/** The game's own English name, or undefined for a stage without data. */
export function stageDataName(stageId: number): string | undefined {
  return ROWS.get(stageId)?.[9];
}

const decoded = new Map<number, StageData>();

export function stageData(stageId: number | undefined): StageData | undefined {
  if (stageId === undefined) return undefined;
  const cached = decoded.get(stageId);
  if (cached) return cached;
  const row = ROWS.get(stageId);
  if (!row) return undefined;
  const [top, bottom, right, left, camTop, camBottom, camRight, camLeft] = row;
  const geometry = GEOMETRY[row[8]]!;
  const data: StageData = {
    blastZone: [top, bottom, right, left],
    cameraBounds: [camTop, camBottom, camRight, camLeft],
    lines: geometry ? geometry.split(";").map(decodeLine) : [],
  };
  decoded.set(stageId, data);
  return data;
}
`;
}

function main(args: string[]): void {
  const json = args.includes("--json");
  const paths = args.filter((arg) => arg !== "--json");
  const roms = paths.map((path) => ({
    name: basename(path),
    rom: new Rom(path),
  }));
  const extracted = roms.map(({ name, rom }) => ({
    name,
    stages: extractVanilla(rom),
    remix: extractRemix(rom),
  }));
  const [first, ...others] = extracted;
  const remix = others.find((other) => other.remix)?.remix;
  if (!first || !remix) {
    console.error(
      "usage: extractStageGeometry.ts [--json] <us.z64> <remix.z64> [...]",
    );
    process.exitCode = 1;
    return;
  }
  if (json) {
    console.log(JSON.stringify(extracted));
    return;
  }
  for (const other of others) {
    const differing = first.stages.filter(
      (stage, i) => JSON.stringify(stage) !== JSON.stringify(other.stages[i]),
    );
    console.log(
      `${other.name}: ${differing.length ? `differs on stages ${differing.map((s) => s.id).join(", ")}` : "identical"}`,
    );
  }
  const stages = [...first.stages, ...remix];
  for (const { id, name, lines } of stages) {
    const moving = lines.filter((line) => line.moving);
    if (moving.length) {
      const groups = [...new Set(moving.map((line) => line.group))];
      const rest = lines.length - moving.length;
      console.log(
        `${hex(id)} ${name}: left out ${moving.length} moving lines (groups ${groups.join(", ")}), kept ${rest}`,
      );
    }
  }
  writeFileSync(
    new URL("../packages/smash-analysis/src/stageData.ts", import.meta.url),
    stageDataSource(stages),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
