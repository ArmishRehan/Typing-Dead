import { sanitize, type SaveData } from './save';

// A save code: the whole save as text a player can copy to another device.
// TD1. + the save as compressed JSON, in base64url (letters, digits, - and _), so it survives chat apps.
// TD0. is the same without compression, for browsers that cannot compress.

const COMPRESSED = 'TD1.', PLAIN = 'TD0.';

function toBase64url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromBase64url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64 + '='.repeat((4 - b64.length % 4) % 4)), c => c.charCodeAt(0));
}
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}
const canCompress = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

export async function encodeSave(save: SaveData): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(save));
  if (!canCompress()) return PLAIN + toBase64url(json);
  return COMPRESSED + toBase64url(await pipe(json, new CompressionStream('deflate-raw')));
}

/** Reads a pasted code. Throws an Error with words for the player if it is not a whole save code. */
export async function decodeSave(text: string): Promise<SaveData> {
  const code = text.replace(/\s+/g, '');   // chat apps and emails often break long text into lines
  const prefix = code.slice(0, 4), body = code.slice(4);
  if ((prefix !== COMPRESSED && prefix !== PLAIN) || !/^[A-Za-z0-9_-]+$/.test(body)) {
    throw new Error('That is not a Typing Dead save code. Copy the whole code, starting with TD1.');
  }
  try {
    let bytes = fromBase64url(body);
    if (prefix === COMPRESSED) {
      if (!canCompress()) throw new Error('This browser is too old to read save codes. Try another browser.');
      bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    }
    const raw: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!raw || typeof raw !== 'object' || (raw as { v?: unknown }).v !== 1) throw new Error('not a save');
    return sanitize(raw);
  } catch (e) {
    if (e instanceof Error && /too old/.test(e.message)) throw e;
    throw new Error('That save code is damaged or cut short. Copy it again, all of it.');
  }
}
