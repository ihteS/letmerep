// Pure helpers shared with the offline client. Keep identifiers stable across devices.
export function exerciseKey(name: string) {
  return name.normalize('NFKC').toLowerCase().trim().replace(/[\s‐‑–-]+/g, ' ');
}

export function validExerciseName(name: string) {
  return name.length <= 100 && /\p{L}/u.test(name) &&
    /^[\p{L}\p{M}\p{N} .,'’°()&+/:‐‑–-]+$/u.test(name);
}

export function exerciseSeed(owner: string, name: string) {
  return 'letmerep:exercise:' + owner + ':' + exerciseKey(name);
}

export function exerciseUUID(hex: string) {
  return [hex.slice(0, 8), hex.slice(8, 12), '8' + hex.slice(13, 16), 'a' + hex.slice(17, 20), hex.slice(20, 32)].join('-');
}
