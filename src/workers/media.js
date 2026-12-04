import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFileAsync } from './queue.js';
import { FORMAT_META } from '../shared/formats.js';

const AUDIO_TARGETS = new Set(['mp3', 'wav', 'm4a', 'flac']);

export async function convertMediaServer({ inputPath, toExt, outDir, baseName }) {
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
  const outName = `${baseName}.${toExt}`;
  const outPath = path.join(outDir, outName);

  const inputFlags = ['-y', '-hide_banner', '-protocol_whitelist', 'file', '-i', inputPath];
  let args;
  if (toExt === 'gif') {
    args = [
      ...inputFlags,
      '-t', '20',
      '-vf', "fps=12,scale='min(480,iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=5",
      outPath,
    ];
  } else if (toExt === 'mp3') {
    args = [...inputFlags, '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', outPath];
  } else if (toExt === 'wav') {
    args = [...inputFlags, '-vn', '-c:a', 'pcm_s16le', outPath];
  } else if (toExt === 'm4a') {
    args = [...inputFlags, '-vn', '-c:a', 'aac', '-b:a', '192k', outPath];
  } else if (toExt === 'flac') {
    args = [...inputFlags, '-vn', '-c:a', 'flac', outPath];
  } else if (toExt === 'mp4') {
    args = [
      ...inputFlags,
      '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '24',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      '-c:a', 'aac',
      '-b:a', '128k',
      outPath,
    ];
  } else if (toExt === 'webm') {
    args = [
      ...inputFlags,
      '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:v', 'libvpx-vp9',
      '-crf', '32',
      '-b:v', '0',
      '-pix_fmt', 'yuv420p',
      '-deadline', 'good',
      '-cpu-used', '4',
      '-c:a', 'libopus',
      outPath,
    ];
  } else if (toExt === 'webp') {
    args = [...inputFlags, '-vcodec', 'libwebp', '-loop', '0', '-q:v', '75', outPath];
  } else if (toExt === 'png') {
    args = [...inputFlags, '-vframes', '1', outPath];
  } else {
    throw new Error(`Unsupported media target: ${toExt}`);
  }

  try {
    await execFileAsync(ffmpeg, args, { timeoutMs: 60000, isolateNetwork: true });
  } catch (err) {
    if (AUDIO_TARGETS.has(toExt) && /does not contain any stream|matches no streams/i.test(err.message)) {
      const noAudio = new Error('This video has no audio track to extract');
      noAudio.statusCode = 400;
      throw noAudio;
    }
    throw err;
  }
  const stat = await fsp.stat(outPath).catch(() => null);
  if (!stat || stat.size === 0) {
    throw new Error('FFmpeg produced empty output');
  }

  const mime = FORMAT_META[toExt]?.mime || 'application/octet-stream';
  return { outputPath: outPath, downloadName: outName, mime };
}
