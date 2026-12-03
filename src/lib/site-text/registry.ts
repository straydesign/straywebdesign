/**
 * Every piece of public wording that can be changed in place, with its default.
 *
 * This is the single source of the default wording: `<T k="…" />` renders the
 * saved override, or the string here. The server refuses to save a key that is
 * not in this map. No server imports: the browser bundle reads it too.
 *
 * To make a new spot editable: add a key here, then render `<T k="that.key" />`
 * where the string used to be. Renaming a key orphans its saved override.
 *
 * Phone number and email stay fixed in code: each is also a link target, and
 * words that disagree with the number they dial are worse than fixed words.
 */
export const SITE_TEXT_DEFAULTS = {
  'home.hero.h1.1': 'I build your site.',
  'home.hero.h1.2': 'You keep doing what you do best.',
  'home.hero.sub': 'I answer my own phone. You see a first version in about a week.',
  'home.hero.note': 'Here’s a few I built. Click one to explore.',
  'home.hero.cta': 'Pick a time',
  'home.hero.text': 'or text me',

  'home.about.kicker': "Who's behind it",
  'home.about.title': 'ABOUT',
  'home.about.name': "I'm Tom.",
  'home.about.body':
    'I build websites for people who have spent years getting good at one thing. We start with a call where you do most of the talking, and I build from what you tell me.',

  'home.why.kicker': 'What working with me is like',
  'home.why.title': 'HOW I WORK',
  'home.why.1.title': 'You call me, and I answer',
  'home.why.1.body':
    'The number on this page is my own phone. Call or text it, before we start or a year after launch.',
  'home.why.2.title': 'I listen first',
  'home.why.2.body':
    'The first call is you talking about your business and the people who come to you. The site is built from your answers.',
  'home.why.3.title': 'You know when things happen',
  'home.why.3.body':
    'You see a first version about a week after your photos reach me. Nothing goes live until you say go.',
  'home.why.4.title': 'The price is on the page',
  'home.why.4.body':
    '$500 to $3,000 to build, and $20 to $100 a month to run it. Tell me what you run and you get your number the same day.',
  'home.why.5.title': 'Plain words, one step at a time',
  'home.why.5.body':
    'I explain each change without the jargon. After launch I show you how the editor works, one step at a time.',
  'home.why.closing':
    'Then I show you how it went, with numbers, over the months after you go live. I count calls and new customers.',

  'home.start.kicker': 'Leave your details and pick a time',
  'home.start.title': 'GET IN TOUCH',
  'home.start.body':
    'Thirty minutes on the phone. You get a plan for what the site should do whether you hire me or not.',

  'footer.text': 'Text me',
  'footer.book': 'Pick a time',
  'footer.name': 'Stray Web Design',
  'footer.privacy': 'Privacy Policy',
} as const;

export type SiteTextKey = keyof typeof SITE_TEXT_DEFAULTS;

export function isSiteTextKey(key: unknown): key is SiteTextKey {
  return typeof key === 'string' && Object.hasOwn(SITE_TEXT_DEFAULTS, key);
}

/**
 * The wording for one key. Layers are read first to last; the first one that
 * mentions the key wins. An empty string in a layer means "use the default".
 */
export function resolveSiteText(
  key: SiteTextKey,
  ...layers: ReadonlyArray<Readonly<Record<string, string>>>
): string {
  const layer = layers.find((l) => Object.hasOwn(l, key));
  const value = layer?.[key];
  return value ? value : SITE_TEXT_DEFAULTS[key];
}
