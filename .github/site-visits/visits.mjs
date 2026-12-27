/* The visits. first: shown one page, then asked what it says. errand: something to find. aim is for whoever reads the visit, never shown. */
const lab = 'You are a postdoc who runs an optics lab in a university: lasers, detectors, some home-built electronics. You are busy and skim.';
export const VISITS = {
  F1: { kind: 'first', who: lab, at: '/jek/', aim: 'custom design work first, then products, then JEKray; press Products or Email us about a project' },
  F2: { kind: 'first', phone: true, who: 'You are an engineer at a small instrument company who may need an outside firm to design something. A colleague sent you this address.', at: '/jek/', aim: 'as F1' },
  F3: { kind: 'first', who: lab, at: '/jek/products.html', aim: 'software now, a photodetector in development' },
  F4: { kind: 'first', phone: true, who: 'You are an optics PhD student. A friend mentioned JEKray and sent you this page.', at: '/jek/products/design-software/jekray/', aim: 'a free optical bench simulator in the browser; press Launch' },
  F5: { kind: 'first', who: 'You are an engineer at a small instrument company looking for an outside firm to design and build a sensor.', at: '/jek/custom-solutions.html', aim: 'they design and build, or review; email them' },
  F6: { kind: 'first', who: lab, at: '/jek/products/photodetectors/', aim: 'not on sale; the specification; email for updates' },
  E1: { who: 'You are a physics student. You have been told JEK has several programs.', at: '/jek/', task: 'You want to design a lens made of several elements. Find which of their programs is the one for that, say how it differs from the others, and open it.' },
  E2: { who: 'You are a PhD student with no budget.', at: '/jek/', phone: true, task: 'Find out what you can do in JEKray without paying, what a free account adds, and what you would have to pay for and how much.' },
  E3: { who: lab, at: '/jek/', task: 'You need a photodetector for 780 nm with a gain of at least 1 MV/A. Find whether theirs would do, and whether you can buy it now.' },
  E4: { who: 'You are an engineer at a small company.', at: '/jek/', phone: true, task: 'You want a mount and detector circuit designed and made. Find whether they take on work like that, what you would get, and how to ask.' },
  E5: { who: 'You lecture in optics at a university and have 120 students on a course.', at: '/jek/', task: 'You would like the whole class to use JEKray. Find how a university is licensed, and how to get a price.' },
  E6: { who: 'You buy equipment for a university department.', at: '/jek/', task: 'Before raising an order with this firm, find what you can buy from them today, at what price, how you would pay, and the registered company you would be dealing with.' },
  E7: { who: 'You are a laser engineer who wants a quick sum and nothing else.', at: '/jek/', phone: true, task: 'Find a calculator for the peak power of a pulsed laser. Then find one for the finesse of a cavity.' },
  E8: { who: 'You have used JEKray a little.', at: '/jek/', task: 'Find the page of the instructions that explains the servo (PID) part. Begin from here and use whatever the site offers, the search box included.' },
  E9: { who: 'You are thinking of giving this firm some work and want to know who they are.', at: '/jek/', task: 'Find who is behind the company, what they have done before, and what the firm has actually built.' },
  E10: { who: 'You typed an address from an old printed handout.', at: '/jek/photodetector.html', phone: true, task: 'You were looking for their photodetector. Get to it from here. Then open JEKray, and from inside JEKray get back to the company’s web site.' },
};
