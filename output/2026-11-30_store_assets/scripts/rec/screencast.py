# -*- coding: utf-8 -*-
"""CDP screencast recorder -> numbered JPEG frames + timestamps.json"""
import os, json, base64, time

class Recorder:
    def __init__(self, page, outdir, quality=92, w=1920, h=1080):
        self.page = page; self.outdir = outdir; os.makedirs(outdir, exist_ok=True)
        self.cdp = page.context.new_cdp_session(page)
        self.frames = []; self.q = quality; self.w = w; self.h = h; self.on = False
        self.cdp.on('Page.screencastFrame', self._frame)

    def _frame(self, ev):
        try:
            self.cdp.send('Page.screencastFrameAck', {'sessionId': ev['sessionId']})
        except Exception:
            pass
        if not self.on:
            return
        ts = ev['metadata'].get('timestamp', time.time())
        fn = os.path.join(self.outdir, f'f{len(self.frames):05d}.jpg')
        with open(fn, 'wb') as f:
            f.write(base64.b64decode(ev['data']))
        self.frames.append({'file': os.path.basename(fn), 't': ts})

    def start(self):
        self.on = True
        self.cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': self.q, 'maxWidth': self.w, 'maxHeight': self.h, 'everyNthFrame': 1})

    def stop(self):
        self.on = False
        try:
            self.cdp.send('Page.stopScreencast')
        except Exception:
            pass
        with open(os.path.join(self.outdir, 'frames.json'), 'w') as f:
            json.dump(self.frames, f)
        return len(self.frames)

def pump(page, seconds):
    """keep the event loop turning so screencast events are processed"""
    end = time.time() + seconds
    while time.time() < end:
        page.wait_for_timeout(30)
