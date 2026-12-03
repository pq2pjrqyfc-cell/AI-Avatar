/**
 * Vision Engine – camera capture (spec §19).
 *
 * The camera is opened only after an explicit tap, the UI shows a live
 * indicator while it is open, and the stream is stopped right after a single
 * frame is captured. Frames are never stored locally; one JPEG is sent with
 * the user's message to the server-side vision model and then discarded.
 */
export interface CapturedFrame { mediaType: 'image/jpeg'; data: string; width: number; height: number }

export function cameraSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

export class CameraSession {
  stream?: MediaStream;
  video?: HTMLVideoElement;

  async open(video: HTMLVideoElement, facing: 'user' | 'environment' = 'user') {
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false });
    this.video = video;
    video.srcObject = this.stream;
    video.muted = true;
    video.setAttribute('playsinline', 'true');
    await video.play();
  }

  /** Grab one frame, downscaled to keep the upload small. */
  capture(maxSide = 1024): CapturedFrame | null {
    const v = this.video;
    if (!v || !v.videoWidth) return null;
    const s = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
    const w = Math.round(v.videoWidth * s), h = Math.round(v.videoHeight * s);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d')!.drawImage(v, 0, 0, w, h);
    const data = c.toDataURL('image/jpeg', 0.82).split(',')[1];
    return { mediaType: 'image/jpeg', data, width: w, height: h };
  }

  close() {
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.video) this.video.srcObject = null;
    this.stream = undefined;
    this.video = undefined;
  }

  get open_() { return !!this.stream; }
}
