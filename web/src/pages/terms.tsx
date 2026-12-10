/** /terms */
import { DocBox, DocPage } from "@/components/doc-page";

export default function Terms() {
  return (
    <DocPage title="Terms" lead="By using poe2filters.com or the PoE2 Filters app you agree to these terms.">
      <p className="text-sm text-tertiary">Last updated: December 10, 2026 (publishing filters on the site ended).</p>
      <DocBox align="start" title="Free">
        <p>PoE2 Filters costs nothing and has no paid features.</p>
      </DocBox>
      <DocBox align="start" title="What it does">
        <p>It helps you get, preview and customize Path of Exile 2 loot filters, installs them in your game folder (desktop app) and keeps them up to date when their base filters are updated.</p>
      </DocBox>
      <DocBox align="start" title="Filters you make">
        <p>Filters made in the editor name PoE2 Filters as the author and you as the co-author, and credit the base filter they're built on. They're yours to use and to pass on with a share link; keep the poe2filters.com notice in the file.</p>
        <p>Publishing filters on the site ended on December 10, 2026. Every filter listed here is made and kept up to date by poe2filters.com.</p>
      </DocBox>
      <DocBox align="start" title="No guarantee">
        <p>PoE2 Filters is provided "as is", without warranty. I'm not responsible for problems caused by filters (for example a hidden item), or by the service changing or stopping. Path of Exile's own terms always apply.</p>
      </DocBox>
      <DocBox align="start" title="Fair use">
        <p>Don't try to overload, attack or misuse the service. I may limit or block access that breaks these rules.</p>
      </DocBox>
      <DocBox align="start" title="Credits">
        <p>The site's filters (their looks, rules and item tiers) are made by poe2filters.com. Path of Exile is a trademark of Grinding Gear Games, and PoE2 Filters isn't affiliated with or endorsed by them.</p>
      </DocBox>
      <DocBox align="start" title="Changes">
        <p>I may update these terms; the date at the top shows the latest version.</p>
      </DocBox>
    </DocPage>
  );
}
