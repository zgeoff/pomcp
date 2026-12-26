import type { releases } from './constants.ts';

export type Release = (typeof releases)[number];
