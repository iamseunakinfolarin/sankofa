import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export type FixtureOptions = { seconds?: number; fastStart?: boolean };

const COLORS = ['0x27306B', '0xB5482A', '0x3D5A3A'];

/**
 * Writes a content folder with three placeholder Shorts made by ffmpeg.
 * These are test files, not content: plain colour cards with a tone.
 * They must never be ingested into a real project.
 */
export async function makeFixtureContent(root: string, opts: FixtureOptions = {}): Promise<void> {
  const seconds = opts.seconds ?? 3;
  await mkdir(root, { recursive: true });
  await writeFile(
    join(root, 'pillars.json'),
    JSON.stringify([
      { slug: 'african-history', name: 'African history', sort_order: 2 },
      { slug: 'nigerian-political-history', name: 'Nigerian political history', sort_order: 1 },
    ]),
  );
  await writeFile(join(root, 'countries.json'), JSON.stringify([{ code: 'NG', name: 'Nigeria' }, { code: 'ML', name: 'Mali' }]));
  await writeFile(join(root, 'eras.json'), JSON.stringify([{ slug: 'medieval', name: 'Medieval', start_year: 500, end_year: 1500 }]));

  for (let n = 1; n <= 3; n++) {
    const slug = `test-short-${n}`;
    const dir = join(root, 'shorts', slug);
    await mkdir(dir, { recursive: true });
    const color = COLORS[n - 1]!;
    await run('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi', '-i', `color=c=${color}:s=720x1280:r=30:d=${seconds}`,
      '-f', 'lavfi', '-i', `sine=frequency=${220 * n}:duration=${seconds}`,
      '-vf', `drawbox=x=0:y='mod(t*200\\,1280)':w=720:h=12:color=white@0.6:t=fill`,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest',
      ...(opts.fastStart === false ? [] : ['-movflags', '+faststart']),
      join(dir, 'video.mp4'),
    ]);
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=${color}:s=720x1280`, '-frames:v', '1', join(dir, 'poster.jpg')]);

    const cueLength = Math.floor((seconds * 1000) / 3);
    await writeFile(
      join(dir, 'captions.json'),
      JSON.stringify({
        version: 1,
        language: 'en',
        cues: [0, 1, 2].map((i) => ({
          start_ms: i * cueLength,
          end_ms: (i + 1) * cueLength - 100,
          text: `Test Short ${n}, caption ${i + 1} of 3.`,
        })),
      }),
    );
    await writeFile(
      join(dir, 'short.json'),
      JSON.stringify(
        {
          slug,
          title: `Test Short ${n}`,
          description: 'A placeholder clip that proves the pipeline. Not real content.',
          pillar: n === 1 ? 'nigerian-political-history' : 'african-history',
          is_dramatized: n === 2,
          sort_order: n,
          video: 'video.mp4',
          poster: 'poster.jpg',
          captions: 'captions.json',
          tags: { countries: n === 1 ? ['NG'] : ['ML'], eras: n === 1 ? [] : ['medieval'] },
          sources: [{ title: `Test source ${n} (not a real citation)`, author: 'Test Fixture', year: 2026 }],
          review: { reviewed_by: 'Test Fixture', reviewed_at: '2026-12-28' },
        },
        null,
        2,
      ),
    );
  }
}
