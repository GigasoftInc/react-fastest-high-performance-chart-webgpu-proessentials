import { PERGB } from 'proessentials-react';

export const BACKGROUND = '#111820';
export const TEXT = '#dce2e8';

export const PINK = '#ff4d7a';
export const AMBER = '#ffb02e';
export const GREEN = '#5ee36a';
export const BLUE = '#4da6ff';
export const VIOLET = '#c98bff';

/** A color of the page as a color of the chart. */
export function chartColor(color: string) {
  const value = parseInt(color.slice(1), 16);
  return PERGB(255, value >> 16, (value >> 8) & 255, value & 255);
}
