// Hands camera pictures to the tracker, one at a time, and reports what it finds.
const LOOK_WIDTH = 512;
const beside = (name) => new URL(name, import.meta.url).href;

// Started through a blob, the worker is held to this page's security policy, so the tracking library cannot call
// other addresses from there either.
function startWorker() {
  return new Promise((ready, fail) => {
    const from = URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(beside('track-worker.js'))})`], { type: 'text/javascript' }));
    const worker = new Worker(from);
    worker.onerror = (e) => { worker.terminate(); fail(new Error(e.message || 'worker did not start')); };
    worker.onmessage = ({ data }) => {
      URL.revokeObjectURL(from);
      if (data.ready) ready(worker); else { worker.terminate(); fail(new Error(data.failed)); }
    };
    worker.postMessage({ start: beside('track-core.js') });
  });
}

const fresh = (video) => { let last = -1; return () => { if (video.readyState < 2 || video.currentTime === last) return false; last = video.currentTime; return true; }; };

export async function startTracking(video, found) {
  const isNew = fresh(video);
  try {
    const worker = await startWorker();
    let busy = false;
    worker.onmessage = ({ data }) => { busy = false; found(data.seen, performance.now() / 1000); };
    worker.onerror = () => { busy = false; };
    return () => {
      if (busy || !isNew()) return;
      busy = true;
      createImageBitmap(video, { resizeWidth: LOOK_WIDTH, resizeHeight: Math.round((LOOK_WIDTH * video.videoHeight) / video.videoWidth) })
        .then((picture) => worker.postMessage({ picture, now: performance.now() }, [picture]))
        .catch(() => { busy = false; }); // the camera is between pictures; the next one will do
    };
  } catch { // no worker here: do it on the page, which is slower but works
    const find = await (await import('./track-core.js')).createTracker();
    return () => { if (isNew()) found(find(video, video.videoWidth / video.videoHeight, performance.now()), performance.now() / 1000); };
  }
}
