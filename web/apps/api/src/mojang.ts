// Proof that someone owns a Minecraft account, checked without asking Mojang: Mojang refuses its
// session server to Cloudflare Workers. Mojang gives every signed-in player a key pair and signs
// the public half together with their UUID (the "player certificate" the game signs chat with).
// The launcher signs our challenge with that key; we check both signatures here.

/** Mojang's `playerCertificateKeys` (https://api.minecraftservices.com/publickeys): RSA, SPKI.
 *  If Mojang replaces them, sign-in says `certificate_invalid` until this list has the new ones. */
export const MOJANG_KEYS = [
  "MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEAylB4B6m5lz7jwrcFz6Fd/fnfUhcvlxsTSn5kIK/2aGG1C3kMy4VjhwlxF6BFUSnfxhNswPjh3ZitkBxEAFY25uzkJFRwHwVA9mdwjashXILtR6OqdLXXFVyUPIURLOSWqGNBtb08EN5fMnG8iFLgEJIBMxs9BvF3s3/FhuHyPKiVTZmXY0WY4ZyYqvoKR+XjaTRPPvBsDa4WI2u1zxXMeHlodT3lnCzVvyOYBLXL6CJgByuOxccJ8hnXfF9yY4F0aeL080Jz/3+EBNG8RO4ByhtBf4Ny8NQ6stWsjfeUIvH7bU/4zCYcYOq4WrInXHqS8qruDmIl7P5XXGcabuzQstPf/h2CRAUpP/PlHXcMlvewjmGU6MfDK+lifScNYwjPxRo4nKTGFZf/0aqHCh/EAsQyLKrOIYRE0lDG3bzBh8ogIMLAugsAfBb6M3mqCqKaTMAf/VAjh5FFJnjS+7bE+bZEV0qwax1CEoPPJL1fIQjOS8zj086gjpGRCtSy9+bTPTfTR/SJ+VUB5G2IeCItkNHpJX2ygojFZ9n5Fnj7R9ZnOM+L8nyIjPu3aePvtcrXlyLhH/hvOfIOjPxOlqW+O5QwSFP4OEcyLAUgDdUgyW36Z5mB285uKW/ighzZsOTevVUG2QwDItObIV6i8RCxFbN2oDHyPaO5j1tTaBNyVt8CAwEAAQ==",
  "MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEAt4t9NPuu7cktclnaH7eZj0omkLcJHeLz5MKsyJEntHZ0INtuBjSSul3Pp3pBeJN8k3ADdcdBLUN90bcAi7WsQqTx3Ft363q3W7TbM8j2iTEdp/0uVspoRt/DP1tkaWFs/w2WwUv9jbVoBUzfUc4pSTIxRwdjmqjZQfvjwKNDbOx3IhP2H0WXodbISejPi1wBZqNW4m1rnZAXp/EpUguxA8mobCa4vUCBkyFDyXdl69/wUSJHyCPmgcMJ364OlAhIqtwVPShBZObvrK/f0BYk6ShJD3N7TFDatSYsIIdcTKRknaIm91s+EsMrdB9U4Yw+ZJ/pyCB4S3vk8zfDCnb0DWIxYH3/EMzaxl77djmTmMzi/JDITup5z3jfWtRZmrAhU2/+W5IO5hEpo3/bCS9PXIY5xb41Lmp2ZO8dXKtyD66Chchy0W129n8vPl2GIruOdrxsjZAHnneyAb9jm0uaGaphwnEnuecX/qgHY6ZMtayvLLsPst8PO6R1vufMy8WqjK+j7LnC1krL7CPDg0NEhyQTmw5l+NCNjSlvB1juM9V4PARg0bYCOkGXm7ydRCjSSH8CJXZpwnd5cBB5WKAX3KPzutRgMi/LFwNSMZzFuUyXaYOZPpD259yqph1LmGqegEdDriACVU+dVEONFMm8eIuBofe7ljmsAFKW9BINwK0CAwEAAQ==",
];

/** What the launcher signs (crates/swoop-core/src/cloud.rs, `proof_message`). A Minecraft server
 *  can get a game client to sign bytes of the server's choosing followed by eight random ones
 *  (1.19's login), so a proof has to end, as well as start, with words of ours. */
export const proofMessage = (challenge: string, uuid: string): Uint8Array =>
  new TextEncoder().encode(
    `Swoop sign-in\napi.swoopclient.com\n${challenge}\n${uuid}\nend of Swoop sign-in`,
  );

export interface Certificate {
  /** SPKI, DER. */
  publicKey: Uint8Array;
  /** Mojang's signature over the UUID, the expiry and the key (`publicKeySignatureV2`). */
  signature: Uint8Array;
  /** Unix milliseconds. */
  expiresAt: number;
}

/** Whether Mojang gave `uuid` this key, and it hasn't expired. */
export async function certified(uuid: string, cert: Certificate): Promise<boolean> {
  if (!(cert.expiresAt > Date.now())) return false;
  const signed = new Uint8Array(24 + cert.publicKey.length);
  const view = new DataView(signed.buffer);
  view.setBigUint64(0, BigInt(`0x${uuid.slice(0, 16)}`));
  view.setBigUint64(8, BigInt(`0x${uuid.slice(16)}`));
  view.setBigUint64(16, BigInt(cert.expiresAt));
  signed.set(cert.publicKey, 24);
  for (const key of MOJANG_KEYS) {
    const spki = Uint8Array.from(atob(key), (c) => c.charCodeAt(0));
    if (await verify("SHA-1", spki, cert.signature, signed)) return true;
  }
  return false;
}

/** RSA PKCS#1 v1.5. False for a key or signature that can't be read, too. */
export async function verify(
  hash: "SHA-1" | "SHA-256",
  spki: Uint8Array,
  signature: Uint8Array,
  data: Uint8Array,
): Promise<boolean> {
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash };
  try {
    const key = await crypto.subtle.importKey("spki", spki, algorithm, false, ["verify"]);
    return await crypto.subtle.verify(algorithm, key, signature, data);
  } catch {
    return false;
  }
}
