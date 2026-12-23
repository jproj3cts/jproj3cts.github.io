import { drawFaraday, faradayPanel, hitFaraday } from './faraday.js';

/* Optical isolator on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/isolator.js */

export const ISOLATOR_UI = {
  draw: drawFaraday, hit: hitFaraday, panel: faradayPanel, rank: 1,
};
