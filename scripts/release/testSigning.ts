// Test helper: disposable minisign keys and signatures in the encoding the
// Tauri CLI writes (base64 of the minisign text file).
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
} from "node:crypto";

const encode = (lines: string[]) =>
  Buffer.from(lines.join("\n") + "\n").toString("base64");

export function disposableKey() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const keyId = randomBytes(8);
  const raw = Buffer.from(publicKey.export({ format: "jwk" }).x!, "base64url");
  return {
    publicKey: encode([
      "untrusted comment: minisign public key",
      Buffer.concat([Buffer.from("Ed"), keyId, raw]).toString("base64"),
    ]),
    sign(data: Uint8Array, version?: string): string {
      const signature = sign(
        null,
        createHash("blake2b512").update(data).digest(),
        privateKey,
      );
      const comment =
        "timestamp:1\tfile:app" + (version ? `\tversion:${version}` : "");
      return encode([
        "untrusted comment: signature from tauri secret key",
        Buffer.concat([Buffer.from("ED"), keyId, signature]).toString("base64"),
        `trusted comment: ${comment}`,
        sign(
          null,
          Buffer.concat([signature, Buffer.from(comment)]),
          privateKey,
        ).toString("base64"),
      ]);
    },
  };
}
