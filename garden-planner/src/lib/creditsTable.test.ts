import { describe, expect, it } from 'vitest'
import { CC_BY_LICENSE, parseCreditsTable } from './creditsTable'

describe('parseCreditsTable', () => {
  it('reads the rows by id, skipping other lines', () => {
    const markdown = [
      '# Credits',
      '',
      'Some text | with a pipe.',
      '| Problem | File | License | Author | Source |',
      '| --- | --- | --- | --- | --- |',
      '| aphids | `aphids.jpg` | Public domain | — | [File:A (7).jpg](https://commons.wikimedia.org/wiki/File:A_(7).jpg) |',
      '| early-blight | `early-blight.jpg` | CC BY 3.0 US | Someone, Bugwood.org | [File:B.jpg](https://commons.wikimedia.org/wiki/File:B.jpg) |',
      '| broken | `broken.jpg` | CC0 | — | no link |',
    ].join('\n')
    expect([...parseCreditsTable(markdown)]).toEqual([
      [
        'aphids',
        {
          license: 'Public domain',
          author: '—',
          source: 'https://commons.wikimedia.org/wiki/File:A_(7).jpg',
        },
      ],
      [
        'early-blight',
        {
          license: 'CC BY 3.0 US',
          author: 'Someone, Bugwood.org',
          source: 'https://commons.wikimedia.org/wiki/File:B.jpg',
        },
      ],
      ['broken', { license: 'CC0', author: '—', source: '' }],
    ])
  })
})

describe('CC_BY_LICENSE', () => {
  it('allows plain CC BY only', () => {
    for (const ok of ['CC BY 3.0', 'CC BY 3.0 US', 'CC BY 4.0', 'CC BY 2.0 AU']) {
      expect(ok).toMatch(CC_BY_LICENSE)
    }
    for (const bad of ['CC BY-SA 4.0', 'CC BY-NC 3.0', 'CC BY-ND 4.0', 'CC0', 'Public domain', 'CC BY']) {
      expect(bad).not.toMatch(CC_BY_LICENSE)
    }
  })
})
