/** /privacy: what the site and app keep today (publisher keys; no Path of Exile sign-in while it's parked). */
import { DocBox, DocPage } from "@/components/doc-page";

export default function Privacy() {
  return (
    <DocPage title="Privacy policy" lead="In short: I keep only what's needed to run PoE2 Filters, there are no accounts, I don't track you, and your filters stay on your own computer.">
      <p className="text-sm text-tertiary">Last updated: December 8, 2026 (cookieless visit counts with Cloudflare Web Analytics).</p>
      <DocBox align="start" title="Who runs PoE2 Filters">
        <p>PoE2 Filters (poe2filters.com and the PoE2 Filters desktop app) is a free fan project, built and run by one developer. For anything about your privacy, email <a href="mailto:contact@poe2filters.com">contact@poe2filters.com</a>.</p>
      </DocBox>
      <DocBox align="start" title="Your filters stay with you">
        <p>There are no accounts. The editor saves your filters, their version history and your pasted items in your own browser (local storage). None of it is uploaded. Share links carry your changes inside the link itself.</p>
      </DocBox>
      <DocBox align="start" title="What the servers store">
        <ul>
          <li><b>Download counts</b> for community filters: to count each download once per person per day, a one-way hash made from your IP address is kept for 8 days. It can't be turned back into your IP address.</li>
          <li><b>Publisher profiles</b> (only if you publish a filter): the display name and avatar you pick, a random tag, and a one-way hash of your publisher key. The key itself is never stored on the servers, so it can't be recovered. A one-way hash of the IP address the profile was made from is kept, to limit how many profiles one connection can make. The filters you publish are public, with your display name.</li>
          <li><b>Ratings and reports</b>: kept with your publisher profile if you have one, otherwise with a one-way hash made from your IP address, so each person rates a filter once. Report notes you write are read only by me, to moderate.</li>
          <li><b>Tester pass</b> (private beta only): a code-derived pass in a cookie, or in the desktop app's system keychain.</li>
          <li><b>Visit counts</b>: the website uses Cloudflare Web Analytics to count page views and measure how fast pages load. It sets no cookies, doesn't use your IP address to identify you, and doesn't follow you across other sites. I only see totals (for example, views per page and country). The desktop app doesn't use it.</li>
          <li><b>Log data</b>: like any website, the servers see your IP address and browser details when you visit. They're used only to keep the service running (for example to stop abusive request rates) and in short-lived error logs.</li>
        </ul>
      </DocBox>
      <DocBox align="start" title="What I never do">
        <ul>
          <li>No ads, no tracking cookies, no personal profiles, and no analytics that follow you. The only third-party scripts are Cloudflare's: the cookieless visit counter above, and the robot check (Turnstile), only on the pages where you make a publisher profile or publish, when it's switched on.</li>
          <li>I never sell or share your data.</li>
          <li>I never ask for your Path of Exile password or account.</li>
        </ul>
      </DocBox>
      <DocBox align="start" title="Services that handle data for PoE2 Filters">
        <ul>
          <li><b>Cloudflare</b> hosts the website, the database and file storage, counts visits without cookies (Web Analytics), and runs the robot check (Turnstile) when you publish.</li>
          <li><b>GitHub</b>: NeverSink's public filters and the desktop app's releases are downloaded from GitHub. No personal data is sent to GitHub.</li>
          <li><b>Grinding Gear Games</b>: once a day the site's server reads GGG's public list of item pictures (pathofexile.com). Pages that show item pictures load them from GGG's image server (web.poecdn.com), so your browser asks GGG for those images. No account data is sent.</li>
        </ul>
      </DocBox>
      <DocBox align="start" title="The desktop app">
        <p>The app runs on your computer. It downloads filters, writes them into your Path of Exile 2 filter folder, and keeps its settings on your computer. It talks only to poe2filters.com and GitHub.</p>
      </DocBox>
      <DocBox align="start" title="Your rights">
        <p>Email <a href="mailto:contact@poe2filters.com">contact@poe2filters.com</a> for a copy of any data about you, a correction or deletion. You can delete your publisher profile yourself on your profile page (poe2filters.com/publisher); its filters are taken down with it. If you're in the European Economic Area or the UK, you have these rights under the GDPR and can complain to your data protection authority. If you're a California resident: I don't sell or share personal information, and using your rights won't change how you're treated.</p>
      </DocBox>
      <DocBox align="start" title="Children">
        <p>PoE2 Filters isn't meant for children under 13 (or the minimum age in your country). I don't knowingly store data about children; if you think I have, email me and I'll delete it.</p>
      </DocBox>
      <DocBox align="start" title="Changes">
        <p>If this policy changes, for example if accounts are added later, I'll update it here first and change the date at the top.</p>
      </DocBox>
    </DocPage>
  );
}
