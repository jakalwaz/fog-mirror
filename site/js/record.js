// Films the mirror itself, on this device.
const KINDS = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const pickKind = (supported) => KINDS.find(supported) ?? null;
export const extension = (kind) => (kind.startsWith('video/mp4') ? 'mp4' : 'webm');

export function film(canvas, sound) {
  const type = globalThis.MediaRecorder && canvas.captureStream ? pickKind((k) => MediaRecorder.isTypeSupported(k)) : null;
  if (!type) return null;
  const stream = canvas.captureStream(30), parts = [];
  if (sound) stream.addTrack(sound);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9_000_000 });
  const done = new Promise((ready, fail) => {
    recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    recorder.onerror = () => fail(new Error('the recording stopped'));
    recorder.onstop = () => { stream.getTracks().forEach((t) => t.stop()); if (parts.length) ready(new Blob(parts, { type })); else fail(new Error('the recording is empty')); };
  });
  done.catch(() => {}); // whoever calls stop() hears about it
  recorder.start(500);
  return { name: `fog-mirror.${extension(type)}`, stop() { if (recorder.state !== 'inactive') recorder.stop(); return done; } };
}
