/** /privacy: what the site and app keep today (no Path of Exile sign-in while it's parked). */
import { DocBox, DocPage } from "@/components/doc-page";

export default function Privacy() {
  return (
    <DocPage title="Privacy policy" lead="In short: I keep only what's needed to run PoE2 Filters, there are no accounts, I don't track you, and your filters stay on your own computer.">
      <p className="text-sm text-tertiary">Last updated: December 7, 2026.</p>
      <DocBox title="Who runs PoE2 Filters">
        <p>PoE2 Filters (poe2filters.com and the PoE2 Filters desktop app) is a free fan project, built and run by one developer. For anything about your privacy, email <a href="mailto:contact@poe2filters.com">contact@poe2filters.com</a>.</p>
      </DocBox>
      <DocBox title="Your filters stay with you">
        <p>There are no accounts. The editor saves your filters, their version history and your pasted items in your own browser (local storage). A screenshot you choose as a preview background stays in your browser too. None of it is uploaded. Share links carry your changes inside the link itself.</p>
      </DocBox>
      <DocBox title="What the servers store">
        <ul>
          <li><b>Download counts</b> for community filters: to count each download once per person per day, a one-way hash made from your IP address is kept for 8 days. It can't be turned back into your IP address.</li>
          <li><b>Tester pass</b> (private beta only): a code-derived pass in a cookie, or in the desktop app's system keychain.</li>
          <li><b>Log data</b>: like any website, the servers see your IP address and browser details when you visit. They're used only to keep the service running (for example to stop abusive request rates) and in short-lived error logs.</li>
        </ul>
      </DocBox>
      <DocBox title="What I never do">
        <ul>
          <li>No analytics, no ads, no tracking cookies and no third-party scripts.</li>
          <li>I never sell or share your data.</li>
          <li>I never ask for your Path of Exile password or account.</li>
        </ul>
      </DocBox>
      <DocBox title="Services that handle data for PoE2 Filters">
        <ul>
          <li><b>Cloudflare</b> hosts the website, the database and file storage.</li>
          <li><b>GitHub</b>: NeverSink's public filters and the desktop app's releases are downloaded from GitHub. No personal data is sent to GitHub.</li>
        </ul>
      </DocBox>
      <DocBox title="The desktop app">
        <p>The app runs on your computer. It downloads filters, writes them into your Path of Exile 2 filter folder, and keeps its settings on your computer. It talks only to poe2filters.com and GitHub.</p>
      </DocBox>
      <DocBox title="Your rights">
        <p>Email <a href="mailto:contact@poe2filters.com">contact@poe2filters.com</a> for a copy of any data about you, a correction or deletion. If you're in the European Economic Area or the UK, you have these rights under the GDPR and can complain to your data protection authority. If you're a California resident: I don't sell or share personal information, and using your rights won't change how you're treated.</p>
      </DocBox>
      <DocBox title="Children">
        <p>PoE2 Filters isn't meant for children under 13 (or the minimum age in your country). I don't knowingly store data about children; if you think I have, email me and I'll delete it.</p>
      </DocBox>
      <DocBox title="Changes">
        <p>If this policy changes, for example if accounts are added later, I'll update it here first and change the date at the top.</p>
      </DocBox>
    </DocPage>
  );
}
