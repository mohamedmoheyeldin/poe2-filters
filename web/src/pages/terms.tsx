/** /terms */
import { DocBox, DocPage } from "@/components/doc-page";

export default function Terms() {
  return (
    <DocPage title="Terms" lead="By using poe2filters.com or the PoE2 Filters app you agree to these terms.">
      <p className="text-sm text-tertiary">Last updated: December 7, 2026.</p>
      <DocBox align="start" title="Free">
        <p>PoE2 Filters costs nothing and has no paid features.</p>
      </DocBox>
      <DocBox align="start" title="What it does">
        <p>It helps you get, preview, customize and share Path of Exile 2 loot filters, installs them in your game folder (desktop app) and keeps them up to date when their base filters are updated.</p>
      </DocBox>
      <DocBox align="start" title="Filters you make and share">
        <p>Filters made here name PoE2 Filters as the author and you as the co-author, and credit the base filter they're built on. Only share filters you made yourself or have the right to share, keep names and descriptions respectful, and credit what you built on. I may remove shared filters that break these rules or that players report as copied, broken or abusive.</p>
        <p>Publishing needs a publisher profile: a display name and a private key. Your key is yours to keep safe. It's the only way to update or remove your filters, and I can't recover a lost key. Published filters are public: anyone may download, use and fork them on PoE2 Filters, with credit to you.</p>
      </DocBox>
      <DocBox align="start" title="No guarantee">
        <p>PoE2 Filters is provided "as is", without warranty. I'm not responsible for problems caused by filters (for example a hidden item), or by the service changing or stopping. Path of Exile's own terms always apply.</p>
      </DocBox>
      <DocBox align="start" title="Fair use">
        <p>Don't try to overload, attack or misuse the service. I may limit or block access that breaks these rules.</p>
      </DocBox>
      <DocBox align="start" title="Credits">
        <p>NeverSink's filters are made by <a href="https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2">NeverSink</a> and used under the MIT license, unchanged. The site's own filters (their looks, rules and item tiers) are made by poe2filters.com. PoE2 Filters isn't made by NeverSink. Path of Exile is a trademark of Grinding Gear Games, and PoE2 Filters isn't affiliated with or endorsed by them.</p>
      </DocBox>
      <DocBox align="start" title="Changes">
        <p>I may update these terms; the date at the top shows the latest version.</p>
      </DocBox>
    </DocPage>
  );
}
