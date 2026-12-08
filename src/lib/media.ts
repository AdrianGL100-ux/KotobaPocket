/** Grabs the current video frame as a small JPEG. */
export async function captureFrame(video: HTMLVideoElement, width = 480): Promise<Blob | null> {
  if (!video.videoWidth) return null;
  const scale = Math.min(1, width / video.videoWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.72));
}

type CapturableVideo = HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream };

function pickMime(): string | undefined {
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) return m;
  }
  return undefined;
}

/**
 * Records the audio of [start, end] by replaying that stretch of the video.
 * The line plays out loud while it records (one more listen never hurts).
 */
export async function recordSegment(video: HTMLVideoElement, start: number, end: number): Promise<Blob | null> {
  const v = video as CapturableVideo;
  const capture = v.captureStream ?? v.mozCaptureStream;
  if (!capture || typeof MediaRecorder === "undefined") return null;
  const wasPaused = video.paused;
  video.pause();
  video.currentTime = Math.max(0, start - 0.15);
  await new Promise<void>((r) => video.addEventListener("seeked", () => r(), { once: true }));
  const stream: MediaStream = capture.call(v);
  const tracks = stream.getAudioTracks();
  if (!tracks.length) return null;
  const rec = new MediaRecorder(new MediaStream(tracks), { mimeType: pickMime() });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((r) => (rec.onstop = () => r(new Blob(chunks, { type: rec.mimeType }))));
  rec.start();
  await video.play();
  await new Promise<void>((r) => {
    const check = () => {
      if (video.currentTime >= end + 0.2 || video.paused || video.ended) {
        video.removeEventListener("timeupdate", check);
        r();
      }
    };
    video.addEventListener("timeupdate", check);
  });
  video.pause();
  rec.stop();
  const blob = await done;
  if (!wasPaused) void video.play();
  return blob.size ? blob : null;
}

/** Records the microphone for `seconds` (shadowing). */
export async function recordMic(seconds: number): Promise<Blob | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  try {
    const rec = new MediaRecorder(stream, { mimeType: pickMime() });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise<Blob>((r) => (rec.onstop = () => r(new Blob(chunks, { type: rec.mimeType }))));
    rec.start();
    await new Promise((r) => setTimeout(r, seconds * 1000));
    rec.stop();
    return await done;
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}

export function playBlob(blob: Blob): Promise<void> {
  const url = URL.createObjectURL(blob);
  const a = new Audio(url);
  return new Promise((resolve) => {
    a.onended = a.onerror = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    void a.play().catch(() => resolve());
  });
}

// ---- Text-to-speech (Japanese voice of the phone) ----
let jaVoice: SpeechSynthesisVoice | null = null;
function pickVoice() {
  const voices = speechSynthesis.getVoices();
  jaVoice = voices.find((v) => v.lang === "ja-JP" && /google/i.test(v.name)) ?? voices.find((v) => v.lang.startsWith("ja")) ?? null;
}
if (typeof speechSynthesis !== "undefined") {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

export function hasJapaneseVoice(): boolean {
  return !!jaVoice;
}

export function speak(text: string, rate = 0.9): Promise<void> {
  if (typeof speechSynthesis === "undefined") return Promise.resolve();
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ja-JP";
  if (jaVoice) u.voice = jaVoice;
  u.rate = rate;
  return new Promise((resolve) => {
    u.onend = u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

export function playUrl(url: string): Promise<void> {
  const a = new Audio(url);
  return new Promise((resolve) => {
    a.onended = a.onerror = () => resolve();
    void a.play().catch(() => resolve());
  });
}
