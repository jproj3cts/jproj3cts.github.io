/* A long name's short stand-in, for what is kept by it: its length and 128 bits mixed from all of it, four lanes of 32
   multiplied and turned through one another at every character (the mixing of MurmurHash3's 128-bit form). Two names of
   one bench's light alike in all of that is a chance of 1 in 10^30 or so for as many as are ever kept. For a name of
   megabytes, a whole field's key, whose answer is a few numbers: the names were all the memory */
export function digest(s) {
  let a = 0x239b961b, b = 0xab0e9789, c = 0x38b34ae5, d = 0xa1e38b93;
  for (let i = 0; i < s.length; i++) {
    const k = s.charCodeAt(i);
    a = b ^ Math.imul(a ^ k, 0x239b961b);
    b = c ^ Math.imul(b ^ k, 0xab0e9789);
    c = d ^ Math.imul(c ^ k, 0x38b34ae5);
    d = a ^ Math.imul(d ^ k, 0xa1e38b93);
  }
  const end = h => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0).toString(36); };
  a += b + c + d; b += a; c += a; d += a;
  return s.length.toString(36) + '.' + end(a) + '.' + end(b) + '.' + end(c) + '.' + end(d);
}
