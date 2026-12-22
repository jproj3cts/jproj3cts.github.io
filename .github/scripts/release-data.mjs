// Documentation only. Keep the numbered releases in the apps' own lists.
// The short titles here are optional. A new release without one still shows every entry.
import { NEWS_ALL as ray } from '../../jek/tools/jekray/news.mjs';
import { NEWS as ion } from '../../jek/tools/jekion/src/ui/news-data.js';
import { NEWS as cad } from '../../jek/tools/jekcad/src/ui/news-data.js';

export const titles = {
  jekray: {
    '1.1': '3D benches, STL models and data export',
    '1.0': 'The free edition and guided tours',
    'Before 1.0': 'Early optical models and optimisation',
  },
  jekion: {
    '1.0': 'Charged-particle simulation and trap analysis',
    '0.1': 'Open beta',
  },
  jekcad: {
    '0.12.0': 'STL import, sub-assemblies and bills of materials',
    '0.11.0': 'Reusable parts and feature selection',
    '0.10.0': 'Threads, section views and DXF export',
    '0.9.0': 'Engineering drawings and PDF export',
    '0.8.0': 'Assembly limits and interference checks',
    '0.7.0': 'Assemblies and multiple Part Studios',
    '0.6.0': 'Short share links and curve trimming',
    '0.5.0': 'Sketch text and imported curves',
    '0.4.0': 'Sharing a Part Studio and using the view cube',
    '0.3.0': 'Sketch tools and geometric constraints',
    '0.2.0': 'Snapping to edges and editing dimensions',
    '0.1.0': 'The first Part Studio',
  },
};

// The open beta was replaced in the app's list when 1.0 shipped (5893e579).
const beta = [
  ['0.1', '4 November 2026', [
    '<b>JEKion, in open beta</b>: a charged-particle optics simulator in the browser, alongside JEKray. Electrodes as shapes or as the bodies of a STEP or STL file, the potential solved by multigrid in planar, cylindrical or three-dimensional symmetry, ions and electrons flown relativistically through it and a uniform magnetic field, with RF voltages, a background gas and space charge; detectors, splats, time-of-flight and energy spectra; a trap analysis giving Mathieu a and q, secular and Penning frequencies.',
    'Examples: an einzel lens, a quadrupole deflector, a linear time-of-flight, a reflectron, a quadrupole mass filter, a Paul trap and a Penning trap.',
    'Export data as CSV, JSON, Excel, NumPy or MATLAB (JEKray’s writers); scripts in JavaScript against the bench (JEKrayPro).',
    '<b>Share links</b>: Share copies a short link that opens the bench as it is now, for anyone (JEKrayPro; a free account keeps three), as JEKray\u2019s do. The potential plotted along the axis, across it, along a picked line or along a particle\u2019s path; a CAD body\u2019s voxels found by winding along three axes; the field strength drawn logarithmically; RF down to single hertz.',
    'The field between the nodes is now the node-centred gradient interpolated within the cell, continuous and exact for a quadratic potential, so a quadrupole’s null is a true null (before, a heavy particle at a null felt a cell’s worth of field stepping in sign). The trap analysis works along the trap’s principal axes, from the Hessian: a quadrupole on the diagonals, or a CAD trap at any angle, reads its true a and q.',
    'A heavy particle at a small energy now moves: the speed was taken from γ, which a nanosphere’s thermal energy (1e-21 of its rest energy) left at exactly 1. A cut that falls outside the array (a file saved on another plane) goes to the analysis point rather than drawing nothing; the 3D view follows every change of the View menu and shows the equipotentials too; labels of electrodes at the same spot stack. The View menu is the one place for what the bench shows, in three submenus, Cut, Potential and Paths (the paths’ colouring moved there from the Bench panel’s Display section, which keeps only the numbers); the potential plots along x, y or z through the analysis point; the Notes section is gone; the end-time histogram waits for three ions.',
  ]],
];

export const releases = {
  JEKray: ray,
  // Treat the literal #cloud=<id> in the original notes as text. An unclosed
  // <id> tag makes Jekyll consume the end of the list and the next releases.
  JEKion: [...ion, ...beta].map(([v, date, items]) =>
    [v, date, items.map(item => item.replaceAll('#cloud=<id>', '<code>#cloud=&lt;id&gt;</code>'))]),
  JEKcad: cad.map(({ v, date, items }) => [v, date, items]),
};

// These apps have no numbered changelog. Record the dates of the changes in Git.
export const milestones = {
  JEKfilm: [
    // 17d27a33, 76956df4, 5668816b, 70be2561
    ['9 December 2026', 'File › Export data began requiring JEKrayPro for every format.'],
    ['24 November 2026', 'Coating files changed to <code>.coat</code>. JEKfilm still opens older <code>.jekfilm</code> files.'],
    ['18 November 2026', 'The browser resumed keeping earlier versions of coatings for signed-out users.'],
    ['12 November 2026', 'Tolerance runs gained a comparison of nominal performance with the range of simulated results.'],
    // 3ab5942d, 23813b11, df518144, ec5a42eb, f1baa7e3, 46af5e49, f824f8e5
    ['11 November 2026', 'A free account gained access to coating files and data exports.'],
    ['10 November 2026', 'Designers could optimise metal and dielectric layers, estimate yield against manufacturing limits and export the results. Plots gained separate views of transmission and absorption.'],
    // 73219300, 867a150b
    ['9 November 2026', 'The <a href="/jek/docs/jekray/jekfilm/">coating designer</a> became a separate app. A coating designed in JEKfilm could be applied to an optical surface in JEKray.'],
  ],
  JEKsuite: [
    // 91dcc1e7, bb1092a1, 0b7c848a, ca091f27
    ['14 December 2026', 'Search and filters made it easier to find individual experimental features.'],
    ['29 November 2026', 'Cloud folders gained file uploads and downloads alongside saved projects.'],
    ['24 November 2026', 'JEKsuite brought experimental settings for the apps together in one place.'],
    ['17 November 2026', 'My parts made saved JEKcad parts available for reuse in assemblies.'],
    // 3966281d, 85c2c282, 0db536ee, bf715704, 642be8cb
    ['10 November 2026', 'JEKspace became JEKsuite. Users could organise projects in folders, undo a deletion and move a bench between workspaces.'],
    ['9 November 2026', 'JEKspace opened as a shared home for cloud projects and team accounts.'],
  ],
};
