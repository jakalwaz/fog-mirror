// Finds a hand and a mouth in a camera picture. All of it runs on this device, from the files in track/.
import { FaceLandmarker, HandLandmarker } from '../track/vision.js';
import { jawOpen, readHand } from './gestures.js';

const LIPS = 13;
const file = (name) => new URL(`../track/${name}`, import.meta.url).href;

async function make(Kind, files, model, extra) {
  const start = (delegate) => Kind.createFromOptions(files, { baseOptions: { modelAssetPath: file(model), delegate }, runningMode: 'VIDEO', ...extra });
  try { return await start('GPU'); } catch { return start('CPU'); } // some computers have no usable graphics chip
}

export async function createTracker() {
  const files = { wasmLoaderPath: file('vision_wasm_internal.js'), wasmBinaryPath: file('vision_wasm_internal.wasm') };
  const hands = await make(HandLandmarker, files, 'hand_landmarker.task', { numHands: 1 });
  const faces = await make(FaceLandmarker, files, 'face_landmarker.task', { numFaces: 1, outputFaceBlendshapes: true });
  let turn = 0, seen = { hand: null, mouth: null };
  // Hand two pictures in three, mouth on the third: writing needs the speed, breathing does not.
  return (picture, aspect, now) => {
    if (turn++ % 3 < 2) {
      const { landmarks: [points], worldLandmarks: [world] } = hands.detectForVideo(picture, now);
      seen = { ...seen, hand: points ? readHand(points, world, aspect) : null };
    } else {
      const found = faces.detectForVideo(picture, now), face = found.faceLandmarks[0];
      seen = { ...seen, mouth: face ? { at: { x: face[LIPS].x, y: face[LIPS].y }, open: jawOpen(found.faceBlendshapes[0]) } : null };
    }
    return seen;
  };
}
