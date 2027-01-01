import { h } from '../../../shared/ui/dom.js';

/* The parts bar's icons, one drawn set: a line drawing for each group of parts, 24 units square. The part itself is in
   the bar's ink (cls g: its glass, palely filled), the light or the signal going through it in its palette's colour
   (cls a; .rt-gicon in style.css). By palette and the group's name, as the parts' own `groups` give them. */
export const GROUP_ICONS = {
  free: {
    'Sources': '<path d="M3 9h10v6H3z"/><path class="a" d="M15 12h7"/>',
    'Screens': '<path d="M14 4v16"/><path class="a" d="M3 12h8M8 9l3 3-3 3"/><path class="dim" d="M18 6v12"/>',
    'Detectors': '<path d="M10 5a7 7 0 0 1 0 14z"/><path class="a" d="M2 12h6"/><path d="M17 12h5"/>',
    'Mirrors': '<path d="M7 4l12 12"/><path class="dim" d="M10 3h2M13 6h2M16 9h2M19 12h2"/><path class="a" d="M3 11h11v10"/>',
    'Lenses': '<path class="g" d="M12 3c4 5 4 13 0 18c-4-5-4-13 0-18z"/><path class="a" d="M2 12h5M17 12h5"/>',
    'Polarisation': '<path class="g" d="M10 3h4v18h-4z"/><path class="a" d="M1 12h9M14 12h9M5 7v10M3 9l2-2 2 2M3 15l2 2 2-2"/><circle class="a" cx="19" cy="12" r="3"/>',
    'Beam splitters': '<path class="g" d="M5 5h14v14H5z"/><path d="M5 19L19 5"/><path class="a" d="M1 12h4M19 12h4M12 1v4"/>',
    'Apertures': '<path d="M12 2v7M12 15v7M9 9h6M9 15h6"/><path class="a" d="M2 12h20"/>',
    'Filters and dispersion': '<path class="g" d="M12 4l8 15H4z"/><path class="a" d="M1 15l7-3M15.5 11l7.5 2M16 13l6 5"/>',
    'Active and atomic': '<path class="g" d="M4 8h16v8H4z"/><path class="a" d="M1 12h22"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/>',
    'Modulators': '<path class="g" d="M8 5h8v14H8z"/><path class="dim" d="M8 9h8M8 15h8"/><path class="a" d="M1 12h7M16 12h7M16 11l6-5"/>',
    'Tabs': '<path d="M8 3v10M16 11v10"/><path class="dim" d="M8 8l8 8"/><path class="a" d="M1 8h7M16 16h7M20 13l3 3-3 3"/>',
  },
  fibre: {
    'Sources': '<path d="M2 8h11v8H2z"/><path class="a" d="M13 12c4 0 3 6 9 6"/>',
    'Splitting and routing': '<path class="a" d="M2 6c6 0 5 5 10 5s4-5 10-5M2 18c6 0 5-5 10-5s4 5 10 5"/>',
    'Polarisation': '<circle class="g" cx="7" cy="9" r="4"/><circle class="g" cx="17" cy="9" r="4"/><path class="a" d="M2 17h20"/><path d="M7 13v4M17 13v4"/>',
    'Filters and spectra': '<path d="M8 6h8v12H8z"/><path class="a" d="M2 12h6M16 9h6M16 12h6M16 15h6"/>',
    'Amplifiers and modulators': '<path d="M8 5l10 7-10 7z"/><path class="a" d="M2 12h6M18 12h4"/>',
    'Detection': '<path d="M12 6a6 6 0 0 1 0 12z"/><path class="a" d="M2 7c6 0 4 5 10 5"/><path d="M18 12h4"/>',
    'Ends and links': '<path d="M14 9h6v6h-6z"/><path class="a" d="M2 17c7 0 5-5 12-5"/><path d="M20 12h2"/>',
  },
  elec: {
    'Sources': '<circle cx="12" cy="12" r="7"/><path d="M12 8.5v4M10 10.5h4M10 15h4"/><path class="a" d="M12 2v3M12 19v3"/>',
    'Amplifiers': '<path d="M7 5l11 7-11 7z"/><path class="a" d="M2 9h5M2 15h5M18 12h4"/>',
    'Filters': '<path d="M3 4v15h18"/><path class="a" d="M4 8h8c4 0 4 9 8 9"/>',
    'Signal handling': '<circle cx="12" cy="12" r="7"/><path d="M7 7l10 10M17 7L7 17"/><path class="a" d="M2 12h3M19 12h3M12 19v3"/>',
    'Control': '<path d="M3 4v15h18"/><path class="a" d="M4 17h3c2 0 1-10 4-10s1 3 4 3h6"/>',
    'Instruments': '<path d="M3 5h18v14H3z"/><path class="a" d="M6 12c2-6 4-6 6 0s4 6 6 0"/>',
  },
  rf: {
    'Horns': '<path d="M2 10h6l8-5v14l-8-5H2z"/><path class="a" d="M19 8c1.6 2.5 1.6 5.5 0 8"/>',
    'Lenses and mirrors': '<path class="g" d="M8 3c4 5 4 13 0 18z"/><path class="a" d="M2 12h6M11 12h4"/><path d="M17 4c4 5 4 11 0 16"/>',
    'Windows': '<path class="g" d="M10 3h4v18h-4z"/><path class="a" d="M2 12h8M14 12h8"/>',
    'Polarisation, splitting and filtering': '<circle cx="12" cy="12" r="8"/><path class="dim" d="M8 5v14M12 4v16M16 5v14"/><path class="a" d="M1 12h22"/>',
    'Loads': '<path d="M20 4v16M20 5l-8 2.5 8 2.5-8 2.5 8 2.5-8 2.5L20 20"/><path class="a" d="M2 12h7M6 9l3 3-3 3"/>',
  },
  pic: {
    'Couplers': '<path class="dim" d="M2 4h20v16H2z"/><path class="a" d="M2 8c6 0 5 3 10 3s4-3 10-3M2 16c6 0 5-3 10-3s4 3 10 3"/>',
    'Rings': '<circle class="a" cx="12" cy="9" r="5.5"/><path class="a" d="M2 17h20"/>',
    'Control and detection': '<path class="a" d="M2 15h20"/><path d="M7 11h10v8H7zM9 11V5M15 11V5"/>',
  },
};
const OTHER = '<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>';
export const groupIconOf = (pal, name) => (GROUP_ICONS[pal] || {})[name] || null;
/* a group's icon (one with no drawing of its own: three dots) */
export function groupIcon(pal, name) {
  const s = h('span', { class: 'rt-gicon', 'aria-hidden': 'true' });
  s.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26">' + (groupIconOf(pal, name) || OTHER) + '</svg>';
  return s;
}
