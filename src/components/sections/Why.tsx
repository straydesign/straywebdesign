import AnimateIn from '@/components/ui/AnimateIn';
import SectionHeading from '@/components/sections/SectionHeading';
import { T } from '@/components/site-text/SiteTextProvider';

/**
 * Why — what working with me is like.
 *
 * Rewritten 2026-09-29 (Tom: "focus more on what those positive reviews said,
 * positioning myself like that"). The five reasons are the five things local
 * owners thank a web designer for most, in order, from
 * Playbook/buyer-language-local-websites.md: responds (46), listened (44),
 * on time (35), fair price (34), patient plain language (30). Each is said as
 * a fact a buyer can check, never as a grade: the brand cannot call itself
 * responsive, it can say whose phone rings.
 *
 * The closing line is a promise about the future rather than a result from the
 * past, because no result exists yet and inventing one would be the easiest
 * lie on the page. What gets counted is calls, which is the same answer the
 * FAQ gives: traffic and time on page move whether or not anybody buys.
 */

/* The words live in lib/site-text/registry.ts (home.why.1 to home.why.5), so
   they can be changed in place on the page. */
const REASONS = [
  { title: 'home.why.1.title', body: 'home.why.1.body' },
  { title: 'home.why.2.title', body: 'home.why.2.body' },
  { title: 'home.why.3.title', body: 'home.why.3.body' },
  { title: 'home.why.4.title', body: 'home.why.4.body' },
  { title: 'home.why.5.title', body: 'home.why.5.body' },
] as const;

export default function Why() {
  return (
    <section
      id="why"
      className="scroll-mt-16 border-b border-border-default bg-surface-page py-20 md:py-28"
      aria-label="How I work"
    >
      <div className="mx-auto max-w-5xl px-5 md:px-8">
        <SectionHeading
          kicker={<T k="home.why.kicker" />}
          title={<T k="home.why.title" />}
          className="mb-2"
        />

        <ul className="mt-12 grid gap-10 md:mt-16 md:grid-cols-2 md:gap-x-12 md:gap-y-12">
          {REASONS.map((reason, i) => (
            <li key={reason.title}>
              <AnimateIn delay={i * 0.05}>
                <h3 className="font-display text-xl font-semibold leading-snug tracking-tight text-text-primary md:text-2xl">
                  <T k={reason.title} />
                </h3>
                <p className="mt-3 font-body text-[15px] leading-relaxed text-text-secondary md:text-base">
                  <T k={reason.body} />
                </p>
              </AnimateIn>
            </li>
          ))}
        </ul>

        <AnimateIn delay={0.2}>
          <p className="mt-14 max-w-2xl border-l-2 border-accent pl-6 font-body text-lg leading-relaxed text-text-primary md:mt-16">
            <T k="home.why.closing" />
          </p>
        </AnimateIn>
      </div>
    </section>
  );
}
