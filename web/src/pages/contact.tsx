/** /contact */
import { DocBox, DocPage } from "@/components/doc-page";

export default function Contact() {
  return (
    <DocPage title="Contact" lead="PoE2 Filters is a free, fan-made home for Path of Exile 2 loot filters, built and run by one developer.">
      <DocBox title="Questions, bugs and ideas">
        <p>Open an issue on <a href="https://github.com/mohamedmoheyeldin/poe2-filters/issues">GitHub</a>. It's the fastest way to get help, and other players can see the answer too. Please say what you did, what you expected, and add a screenshot if you can.</p>
      </DocBox>
      <DocBox title="Business, legal and privacy requests">
        <p>Email <a href="mailto:contact@poe2filters.com">contact@poe2filters.com</a>. This address is for business, legal and privacy matters (for example a request to see or delete your data). For help with the app or the website, GitHub is the better place.</p>
      </DocBox>
      <DocBox title="About NeverSink's filters">
        <p>poe2filters.com doesn't change NeverSink's filters. They're his work, offered here exactly as he releases them. All this site does is make them easier for any PoE2 player to find, preview, install and keep up to date.</p>
        <p>Questions about NeverSink's filters, or which items his tiers show, belong on <a href="https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2">NeverSink's repository</a>. Questions about this site, the app or the filters made by poe2filters.com: write here.</p>
      </DocBox>
      <DocBox title="Analytics and cookies">
        <p>This site has <b>no ads</b> and <b>no tracking cookies</b>. It counts visits with Cloudflare Web Analytics, which sets no cookies and doesn't follow you across other sites. The only cookie is <code>poe2fu_beta</code>, which remembers a tester code; it's first-party, <i>HttpOnly</i> and <i>Secure</i>, and isn't used for anything else. The <a href="/privacy">privacy policy</a> lists everything that's stored.</p>
      </DocBox>
    </DocPage>
  );
}
