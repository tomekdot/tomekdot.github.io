/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { defaultSchema } from 'rehype-sanitize';
import type { Options as SanitizeOptions } from 'rehype-sanitize';

/**
 * Hardened rehype-sanitize schema for untrusted GitHub README HTML.
 * Keeps standard documentation elements (tables, details/summary, kbd, picture/source,
 * headings, code blocks, safe links/images) while stripping scripts, iframes, styles,
 * forms, event handlers, and dangerous URL schemes (javascript:, vbscript:, data:).
 */
const STRIPPED_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'textarea',
  'select',
  'button',
];

export const readmeSanitizeSchema: SanitizeOptions = {
  ...defaultSchema,
  tagNames: Array.from(
    new Set([
      ...(defaultSchema.tagNames || []),
      'details',
      'summary',
      'kbd',
      'picture',
      'source',
      'figure',
      'figcaption',
      'mark',
      'abbr',
      'ins',
      'del',
      'sup',
      'sub',
      'center',
    ])
  ).filter((tag) => !STRIPPED_TAGS.includes(tag)),
  attributes: {
    ...defaultSchema.attributes,
    '*': [
      ...(defaultSchema.attributes?.['*'] || []),
      'align',
      'dir',
      'lang',
      'title',
      'id',
      'className',
    ],
    a: [
      ...(defaultSchema.attributes?.a || []),
      'href',
      'name',
      'title',
      'rel',
      'target',
    ],
    img: [
      ...(defaultSchema.attributes?.img || []),
      'src',
      'alt',
      'title',
      'width',
      'height',
      'loading',
      'decoding',
      'align',
    ],
    source: ['srcSet', 'media', 'type', 'sizes', 'width', 'height'],
    code: [...(defaultSchema.attributes?.code || []), ['className', /^language-./, /^hljs/]],
    pre: [...(defaultSchema.attributes?.pre || []), ['className', /^language-./, /^hljs/]],
    details: ['open'],
    th: [...(defaultSchema.attributes?.th || []), 'align', 'colSpan', 'rowSpan', 'scope'],
    td: [...(defaultSchema.attributes?.td || []), 'align', 'colSpan', 'rowSpan'],
    h1: [...(defaultSchema.attributes?.h1 || []), 'id', 'align'],
    h2: [...(defaultSchema.attributes?.h2 || []), 'id', 'align'],
    h3: [...(defaultSchema.attributes?.h3 || []), 'id', 'align'],
    h4: [...(defaultSchema.attributes?.h4 || []), 'id', 'align'],
    h5: [...(defaultSchema.attributes?.h5 || []), 'id', 'align'],
    h6: [...(defaultSchema.attributes?.h6 || []), 'id', 'align'],
    p: [...(defaultSchema.attributes?.p || []), 'align'],
    div: [...(defaultSchema.attributes?.div || []), 'align', 'className'],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ['http', 'https', 'mailto'],
    src: ['http', 'https'],
    srcSet: ['http', 'https'],
  },
  clobberPrefix: 'readme-',
  strip: STRIPPED_TAGS,
};
