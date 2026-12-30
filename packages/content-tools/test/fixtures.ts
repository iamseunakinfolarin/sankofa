import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export type FixtureOptions = { seconds?: number; fastStart?: boolean; /** Also write people and a collection of five stories. */ stories?: boolean };

const COLORS = ['0x27306B', '0xB5482A', '0x3D5A3A'];
const REVIEW = { reviewed_by: 'Test Fixture', reviewed_at: '2026-12-28' };

const FILLER = [
  'This is placeholder text for testing the reader. It is not history and it is not a real story. It exists so the layout, the text size control and the progress rail have something to work with.',
  'A second paragraph follows, a little longer than the first, so that the page needs to scroll on a phone. It has *a few words in italic* and **a few in bold** to check that both are drawn.',
  'Letters that the fonts must draw correctly: Ẹ káàárọ̀ (Yoruba), Ụtụtụ ọma (Igbo), Ina kwana (Hausa), and the single letters ẹ́ ọ̀ ṣ ị ụ ṅ ǹ ḿ ɓ ɗ ƙ ƴ.',
  'More filler. A reader taps a paragraph to save it or share it as a quote, so each paragraph keeps a permanent id even when the text around it is edited.',
  'Still more filler, to give the progress rail some distance to travel. Nothing in this paragraph is true or false; it is only here to take up room.',
  'The last paragraph of the placeholder. After it come the sources, the linked Short when there is one, and the next story in the collection.',
];

/** A collection of five placeholder stories. Test text only: never real content. */
export async function makeFixtureCollection(root: string): Promise<void> {
  const dir = join(root, 'collections', 'test-collection');
  await mkdir(dir, { recursive: true });
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0x27306B:s=1200x800', '-frames:v', '1', join(dir, 'cover.jpg')]);
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0xD99A2B:s=1200x750', '-frames:v', '1', join(dir, 'figure.jpg')]);
  await writeFile(
    join(dir, 'collection.json'),
    JSON.stringify(
      {
        slug: 'test-collection',
        title: 'Test Collection',
        description: 'Five placeholder stories that prove the reader works. Not real content.',
        pillar: 'african-history',
        cover: { file: 'cover.jpg', credit: 'Illustration: a plain colour card made for testing' },
        stories: [1, 2, 3, 4, 5].map((n) => `test-story-${n}`),
        review: REVIEW,
      },
      null,
      2,
    ),
  );
  for (let n = 1; n <= 5; n++) {
    const header = [
      '---',
      `title: Test Story ${n}`,
      `summary: Placeholder story ${n} of 5. Not real content.`,
      'tags:',
      `  countries: [${n % 2 ? 'NG' : 'ML'}]`,
      '  eras: [medieval]',
      `  people: [${n === 1 ? 'test-person' : ''}]`,
      ...(n === 1
        ? ['images:', '  - file: figure.jpg', '    alt: A plain ochre rectangle', '    caption: A test image, not a photograph.', '    kind: illustration']
        : []),
      'sources:',
      `  - title: Test source A for story ${n} (not a real citation)`,
      '    author: Test Fixture',
      '    year: 2026',
      `  - title: Test source B for story ${n} (not a real citation)`,
      '    publisher: Test Press',
      'review:',
      '  reviewed_by: Test Fixture',
      "  reviewed_at: '2026-12-28'",
      '---',
    ];
    const body = [
      FILLER[0],
      FILLER[1],
      ...(n === 1 ? ['![](figure.jpg)'] : []),
      '## A heading inside the story',
      FILLER[2],
      '> A placeholder quotation, set apart from the text around it.',
      FILLER[3],
      FILLER[4],
      FILLER[5],
    ];
    await writeFile(join(dir, `test-story-${n}.md`), `${header.join('\n')}\n\n${body.join('\n\n')}\n`);
  }
}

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

  if (opts.stories) {
    await writeFile(
      join(root, 'people.json'),
      JSON.stringify([
        { slug: 'test-person', name: 'Test Person', born: '1900', died: '1980', is_living: false, country: 'NG', review: REVIEW },
        { slug: 'test-living-person', name: 'Test Living Person', born: '1960', is_living: true, country: 'NG', review: REVIEW },
      ]),
    );
    await makeFixtureCollection(root);
  }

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
          ...(n === 1 && opts.stories ? { story: 'test-story-1' } : {}),
          sources: [{ title: `Test source ${n} (not a real citation)`, author: 'Test Fixture', year: 2026 }],
          review: REVIEW,
        },
        null,
        2,
      ),
    );
  }
}
