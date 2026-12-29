/* ==========================================================================
   Fibre components and instruments at their real size
   Each kind's body: its length along its ports' axis (L, mm), its depth across the bench (D) and its height (H), and
   how it is built (style): a 'tube' (a fused coupler, an inline isolator: a cylinder D across, its fibres leaving its
   ends as pigtails), an 'inline' part (a coaxial filter or attenuator: a barrel D across with an SMA at each end, or a
   bulkhead feedthrough), a 'box' (a module), a 'case' (a benchtop instrument), or 'paddles' (a paddle polarisation
   controller), and where a real one's fibres leave it otherwise than its symbol's do, its ports (as the symbol's, sides
   [x, y] of a 14 by 9 box). These are typical figures for each kind, not any one product's (the docs say so). A kind not listed
   keeps the schematic symbol's size (core blocks of the electronics, a mod's component). Every benchtop instrument ('case')
   is 150 deep, so a row of them stands flush front and back and leaves the bench to the optics (many real ones are
   deeper: their fronts, which are what is worked with, are at a real one's size).
   compact: the same instrument as a small module, for a bench its case would crowd (el.compact, its Size in its panel):
   only its body and where its ports stand differ, its inputs on one end and its outputs on the other as a block's are.
   A new one from the palette is compact; a file that does not say is full size.
   ========================================================================== */
export const NET_SIZE = {
  fcomp: {
    laser: { L: 250, D: 150, H: 100, style: 'case', ports: [[0.74, -1]] },   // a benchtop fibre-coupled laser: its output on its front, bottom right
    split: { L: 55, D: 5, H: 5, style: 'tube' },           // a fused 1x2 splitter
    coupler: { L: 55, D: 5, H: 5, style: 'tube' },         // a fused 2x2 coupler
    wdm: { L: 55, D: 5, H: 5, style: 'tube' },             // a fused WDM
    pbs: { L: 40, D: 5.5, H: 5.5, style: 'tube' },         // an inline polarisation beam splitter
    fmir: { L: 30, D: 4.5, H: 4.5, style: 'tube' },            // a fibre loop mirror in its sleeve
    switch: { L: 60, D: 35, H: 15, style: 'box' },         // an optomechanical switch with connectors
    delay: { L: 150, D: 45, H: 35, style: 'box' },         // a motorised delay line
    stretch: { L: 65, D: 65, H: 25, style: 'box' },        // a piezo fibre stretcher
    tbf: { L: 100, D: 60, H: 20, style: 'box' },           // a tunable filter module
    depol: { L: 60, D: 5.5, H: 5.5, style: 'tube' },       // an inline Lyot depolariser
    star: { L: 100, D: 80, H: 10, style: 'box' },          // a star coupler's box
    osa: { L: 425, D: 150, H: 220, style: 'case', ports: [[0.76, -1]] },   // a benchtop optical spectrum analyser: its input on its front, bottom right
    circ: { L: 50, D: 5.5, H: 5.5, style: 'tube', ports: [[-1, 0.5], [1, 0], [-1, -0.5]] },   // an inline circulator: ports 1 and 3 out of one end, 2 the other
    iso: { L: 35, D: 5.5, H: 5.5, style: 'tube' },         // an inline isolator
    voa: { L: 35, D: 10, H: 8, style: 'box' },             // an inline variable attenuator
    pc: { L: 216, D: 40, H: 80, style: 'paddles', axisZ: 14 },   // a three-paddle polarisation controller (paddles 56 mm across on 8 mm necks, the fibre 14 mm up)
    pol: { L: 35, D: 5.5, H: 5.5, style: 'tube' },         // an inline polariser
    fm: { L: 30, D: 5.5, H: 5.5, style: 'tube' },          // a Faraday mirror
    fbg: { L: 40, D: 4.5, H: 4.5, style: 'tube' },             // a Bragg grating in its protective sleeve
    term: { L: 20, D: 3, H: 3, style: 'tube' },            // a fibre terminator
    pd: { L: 70, D: 40, H: 25, style: 'box' },             // a fibre-coupled photodetector
    pdiode: { L: 34, D: 24, H: 18, style: 'box' },         // a fibre-coupled photodiode (bare: its photocurrent out), a small box
    thru: { L: 20, D: 10, H: 10, style: 'tube' },          // a bulkhead mating sleeve
    amp: { L: 300, D: 150, H: 90, style: 'case', ports: [[0.58, -1], [0.74, -1]] },   // a benchtop fibre amplifier: its input and output on its front, bottom right
    aom: { L: 70, D: 20, H: 15, style: 'box' },            // a fibre-coupled acousto-optic modulator
    eom: { L: 85, D: 15, H: 10, style: 'box' },            // a fibre-coupled electro-optic modulator
  },
  elec: {
    scope: { L: 320, D: 150, H: 160, style: 'case', compact: { L: 70, D: 50, H: 25, style: 'box' } },      // a bench oscilloscope
    spec: { L: 400, D: 150, H: 180, style: 'case', compact: { L: 60, D: 40, H: 25, style: 'box' } },       // an RF spectrum analyser
    lockin: { L: 430, D: 150, H: 130, style: 'case', compact: { L: 80, D: 60, H: 25, style: 'box' } },     // a lock-in amplifier (19-inch)
    sig: { L: 260, D: 150, H: 105, style: 'case', compact: { L: 60, D: 40, H: 20, style: 'box' } },        // a function generator
    dc: { L: 210, D: 150, H: 100, style: 'case', compact: { L: 50, D: 30, H: 20, style: 'box' } },         // a bench DC supply
    noise: { L: 210, D: 150, H: 90, style: 'case', compact: { L: 50, D: 30, H: 20, style: 'box' } },       // a noise source
    daq: { L: 140, D: 90, H: 25, style: 'box', compact: { L: 60, D: 40, H: 20, style: 'box' } },           // a USB DAQ
    servo: { L: 160, D: 120, H: 45, style: 'box', compact: { L: 70, D: 50, H: 25, style: 'box' } },        // a servo controller (a PID box)
    amp: { L: 50, D: 25, H: 18, style: 'box' },            // a connectorised amplifier
    tia: { L: 60, D: 40, H: 25, style: 'box' },            // a transimpedance amplifier module
    comp: { L: 50, D: 30, H: 18, style: 'box' },           // a comparator board in its box
    sum: { L: 45, D: 30, H: 15, style: 'box' },            // a summing box
    custom: { L: 60, D: 40, H: 20, style: 'box' },         // a module of one's own
    mixer: { L: 35, D: 30, H: 15, style: 'box' },          // a connectorised mixer (L, R and I ports)
    biastee: { L: 35, D: 30, H: 15, style: 'box' },        // a bias tee
    lpf: { L: 40, D: 10, H: 10, style: 'inline' },         // an inline coaxial low-pass filter
    hpf: { L: 40, D: 10, H: 10, style: 'inline' },         // an inline coaxial high-pass filter
    bpf: { L: 45, D: 10, H: 10, style: 'inline' },         // an inline coaxial band-pass filter
    att: { L: 25, D: 9, H: 9, style: 'inline' },           // an inline coaxial attenuator
    thru: { L: 20, D: 14, H: 14, style: 'inline' },        // a bulkhead coaxial feedthrough
  },
};
/* a tube's fibres leave its ends as pigtails this long before their ports */
export const PIGTAIL = 6;
/* a kind's own body, full size, whatever size this one is drawn */
export const netFull = el => (el && NET_SIZE[el.type] && NET_SIZE[el.type][el.type === 'fcomp' && el.kind === 'pd' && el.diode && !el.balanced ? 'pdiode' : el.kind]) || null;
export const netSize = el => { const T = netFull(el); return T && el.compact && T.compact || T; };
/* a benchtop instrument, by its kind (a compact one too): it has a POWER switch */
export const netSwitched = el => { const T = netFull(el); return !!T && T.style === 'case'; };
/* each family's line across a boxed part's plate and an instrument's front: red for the fibre parts and instruments, amber
   for the electronics (the bench's own colours for them: a fibre's ports rose, a wire's gold) */
export const NET_ACCENT = { fcomp: '#c8282c', elec: '#d0861e' };
export const netAccent = el => NET_ACCENT[el && el.type] || NET_ACCENT.fcomp;
/* A part's place on the bench from its schematic symbol (w by h, mm): the symbol drawn k times its size inside the real
   body (k at least 1: a slim part keeps its symbol at its size, a large one fills its case with it), the footprint
   (len by depth) the body's, or the symbol's where that is larger, and a port at schematic (x, y) moved to the body's
   ends along x and scaled with the symbol across. */
export function netFit(el, w, h) {
  const T = netSize(el);
  if (!T) return { k: 1, len: w, depth: h, T: null };
  const k = Math.max(1, Math.min(T.L / w, T.D / h));
  return { k, h, len: Math.max(w * k, T.L + (T.style === 'tube' ? 2 * PIGTAIL : 0)), depth: Math.max(h * k, T.D), T };
}
/* (a box's or a case's ports on its ends spread across it no further than PORT_SPREAD of the way from its middle to its
   sides, so each connector stands clear of the corner) */
export const PORT_SPREAD = 0.62;
export const netPlace = (F, w, p) => {
  const ends = F.T && F.T.style !== 'tube' && F.T.style !== 'paddles' && Math.abs(p.dx || 0) > 0.5;
  return Object.assign({}, p, { x: p.x * F.len / w, y: p.y * (ends ? Math.min(F.k, PORT_SPREAD * F.depth / F.h) : F.k) });
};
