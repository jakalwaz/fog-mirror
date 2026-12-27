# Fog Mirror

![Fog Mirror](preview.jpg)

A mirror you can breathe on. Open your mouth and the glass steams up. Point one finger to write in it, open your hand to stop, make a fist to wipe it. Pinching finger and thumb together writes too. A small ring shows where your finger is, and closes in as you are about to touch.

**Hide a message** makes a link that opens on a clean mirror. A finger leaves oil on real glass, so old writing comes back when it fogs again. Here, their breath brings yours back, stroke by stroke, in the order you wrote it.

**Save** keeps a picture, or a short video of the glass fogging up and the writing appearing.

It also works without a camera. Hold a finger (or the mouse) still on clear glass to breathe on it, then draw in the fog. With a keyboard, B breathes, the arrow keys move the finger and space puts it down and lifts it.

## Run it

`site/` is plain files. Put it on any static host, in a subfolder if you like. The camera needs an `https` address (or `localhost`), and opening `index.html` from a folder will not work. To try it here:

    npx serve site

## Good to know

- The camera picture stays on the device. The page's security policy blocks requests to other addresses, including the tracking library's own usage reports.
- A message travels inside its link, after the `#`, so it is not sent to a server. Anyone with the link can read it.
- The first camera start loads about 26 MB, mostly the hand and face tracker. On mobile data that is noticeable.
- Sound is off until you turn it on.
- Videos are mp4 where the browser can make them, otherwise webm.
- Without WebGL2 the mirror still works, but the fog is plain, with no droplets. A device that cannot keep up gets a softer picture instead of a jerky one.
- If writing starts by itself or will not start, lower or raise `CURLED` a little in `site/js/gestures.js`.

## Where things are

In `site/js/`: `glass.js` is the fog, the lines and the link. `mirror.js` is what happens over time, and `drips.js` the running water. `gestures.js` turns a shaky hand into a steady one. `paint.js` and `shaders.js` draw it, `room.js` is the room you see without a camera, and `flat.js` is the plain version. `track*.js` run the tracker away from the page, so it never holds up the drawing.

## Tests

    node --test

Inspired by a reel from [lilian.chiuuu](https://www.instagram.com/reel/Dd_i5mBR4Ji/). Tracking is [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0, `site/track/LICENSE.txt`). The font is Overlock (SIL Open Font License, `site/fonts/LICENSES.txt`).
