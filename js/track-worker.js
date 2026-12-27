// The tracker, away from the page, so finding a hand never holds up the drawing. An ordinary script and not a
// module, because the tracker's own loader needs importScripts.
let find = null;
onmessage = async ({ data }) => {
  if (data.start) {
    try { find = await (await import(data.start)).createTracker(); postMessage({ ready: true }); } catch (e) { postMessage({ failed: String(e) }); }
    return;
  }
  try { postMessage({ seen: find(data.picture, data.picture.width / data.picture.height, data.now) }); } catch (e) { postMessage({ seen: { hand: null, mouth: null }, failed: String(e) }); }
  data.picture.close();
};
