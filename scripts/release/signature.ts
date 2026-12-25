// Verifies Tauri updater signatures with Node's crypto. Tauri uses minisign
// and base64-encodes the whole key and signature text files.
import { createHash, createPublicKey, verify } from "node:crypto";

const PLACEHOLDER = "REPLACE_WITH_";

const lines = (encoded: string) =>
  Buffer.from(encoded.trim(), "base64").toString("utf8").split("\n");

export function assertPublicKey(encoded: string) {
  if (encoded.startsWith(PLACEHOLDER))
    throw new Error("The updater public key is still the placeholder.");
  const bytes = Buffer.from(lines(encoded)[1] ?? "", "base64");
  if (bytes.length !== 42 || bytes.toString("latin1", 0, 2) !== "Ed")
    throw new Error("The updater public key is not a minisign public key.");
  return {
    keyId: bytes.subarray(2, 10),
    key: createPublicKey({
      key: {
        kty: "OKP",
        crv: "Ed25519",
        x: bytes.subarray(10).toString("base64url"),
      },
      format: "jwk",
    }),
  };
}

/** Throws unless `data` was signed by `publicKey` for exactly `version`. */
export function verifySignature(
  data: Uint8Array,
  signature: string,
  publicKey: string,
  version: string,
) {
  const { keyId, key } = assertPublicKey(publicKey);
  const [, encoded = "", comment = "", global = ""] = lines(signature);
  const bytes = Buffer.from(encoded, "base64");
  // "ED" is minisign's prehashed form, the only one the Tauri CLI writes.
  if (
    bytes.length !== 74 ||
    bytes.toString("latin1", 0, 2) !== "ED" ||
    !comment.startsWith("trusted comment: ")
  )
    throw new Error("Malformed updater signature.");
  if (!bytes.subarray(2, 10).equals(keyId))
    throw new Error("The signature was made with a different key.");
  const signed = bytes.subarray(10);
  const hash = createHash("blake2b512").update(data).digest();
  if (!verify(null, hash, key, signed))
    throw new Error("The signature does not match the file.");
  const trusted = comment.slice("trusted comment: ".length);
  if (
    !verify(
      null,
      Buffer.concat([signed, Buffer.from(trusted)]),
      key,
      Buffer.from(global, "base64"),
    )
  )
    throw new Error("The signature's trusted comment was altered.");
  // Binds the file to its release, so a manifest cannot relabel an older one.
  if (!trusted.split("\t").includes(`version:${version}`))
    throw new Error(`The signature is not for version ${version}.`);
}
