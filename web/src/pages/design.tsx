/**
 * /design: the living design system. Everything on this page is read from the generated token
 * list (web/src/generated/tokens.json, built from design/tokens/*.tokens.json) or is a real
 * component, so it can't drift from the site. The written rules: docs/design-system/.
 */
import { useMemo, useState, type ReactNode } from "react";
import { Check, Copy01, Printer } from "@untitledui/icons";
import type { Style } from "@filter/style";
import tokenData from "@/generated/tokens.json";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { NativeSelect } from "@/components/base/select/select-native";
import { ItemLabel } from "@/components/poe2/item-label";
import { SourceBadge } from "@/components/poe2/community";
import { FilterPrintCard } from "@/components/poe2/filter-print-card";
import { Disclosure, PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { cx } from "@/utils/cx";

interface Token { path: string; tier: string; type: string; css: string; value: string; resolved: string; alias: string | null; aliasedBy: string[]; description: string; app: boolean }
interface Pair { fg: string; bg: string; min: number; label: string; known: string | null; ratio: number; pass: boolean }
const TOKENS = tokenData.tokens as Token[];
const CONTRAST = tokenData.contrast as Pair[];
const byPath = new Map(TOKENS.map((t) => [t.path, t]));
const tok = (p: string) => byPath.get(p)!;
const SOURCE = "https://github.com/mohamedmoheyeldin/poe2-filters/blob/website-v2/design/tokens";

const NAV = [
  ["principles", "Principles"], ["brand", "Brand and story"], ["color", "Color"], ["type", "Typography"],
  ["space", "Space, shape, motion"], ["components", "Components"], ["dos", "Do and don't"], ["flows", "Flows and wireframes"],
  ["print", "Print and sharing"], ["app", "Desktop app"], ["tokens", "Every token"],
] as const;

/* ---------- Small pieces ---------- */

function CopyButton({ text, label }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 self-start rounded-md px-1 py-0.5 text-left font-mono break-all text-xs text-tertiary outline-focus-ring transition hover:bg-tertiary hover:text-secondary focus-visible:outline-2"
      aria-label={`Copy ${text}`}
      onClick={() => {
        navigator.clipboard?.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {label ?? text}
      {done ? <Check className="size-3.5 text-success-primary" aria-hidden /> : <Copy01 className="size-3.5" aria-hidden />}
    </button>
  );
}

function Swatch({ path, wide }: { path: string; wide?: boolean }) {
  const t = tok(path);
  return (
    <div className={cx("flex flex-col gap-1.5", wide ? "w-full sm:w-56" : "w-36")}>
      <div className="h-14 rounded-lg border border-secondary" style={{ background: `var(${t.css}, ${t.resolved})` }} />
      <span className="text-sm font-semibold text-primary">{path.split(".").pop()}</span>
      <CopyButton text={`var(${t.css})`} label={t.css} />
      <span className="font-mono text-xs text-quaternary">{t.alias ? `→ ${t.alias.replace("color.", "")} · ` : ""}{t.resolved}</span>
      {wide && t.description && <span className="text-xs text-tertiary">{t.description}</span>}
    </div>
  );
}

function Ramp({ name }: { name: string }) {
  const steps = TOKENS.filter((t) => t.path.startsWith(`color.${name}.`));
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-secondary capitalize">{name}</p>
      <div className="grid grid-cols-6 overflow-hidden rounded-lg border border-secondary sm:grid-cols-12">
        {steps.map((t) => {
          const light = parseInt(t.path.split(".").pop()!) <= 300;
          return (
            <div key={t.path} className="flex h-20 flex-col justify-end p-1.5 font-mono text-[11px] leading-tight" style={{ background: `var(${t.css})`, color: light ? "var(--p2-neutral-950)" : "var(--p2-neutral-50)" }} title={`${t.css}: ${t.value}`}>
              <b>{t.path.split(".").pop()}</b>
              <span className="opacity-80">{t.value}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DoDont({ good, bad, doText, dontText }: { good: ReactNode; bad: ReactNode; doText: string; dontText: string }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <figure className="flex flex-col gap-3 rounded-xl border border-[var(--p2-success)] bg-secondary p-5">
        <div className="flex min-h-28 items-center justify-center rounded-lg bg-primary p-4">{good}</div>
        <figcaption className="text-md text-secondary"><b className="text-[var(--p2-success-text)]">✓ Do.</b> {doText}</figcaption>
      </figure>
      <figure className="flex flex-col gap-3 rounded-xl border border-[var(--p2-error)] bg-secondary p-5">
        <div className="flex min-h-28 items-center justify-center rounded-lg bg-primary p-4">{bad}</div>
        <figcaption className="text-md text-secondary"><b className="text-[var(--p2-error-text)]">✗ Don't.</b> {dontText}</figcaption>
      </figure>
    </div>
  );
}

/* ---------- Color-blind check: SVG filters (Machado et al. 2009, severity 1) ---------- */

const CVD = {
  none: "Normal vision",
  protan: "Protanopia (no red cones)",
  deutan: "Deuteranopia (no green cones)",
  tritan: "Tritanopia (no blue cones)",
  achroma: "Grayscale (no color)",
} as const;
type Cvd = keyof typeof CVD;
const CVD_MATRIX: Record<Exclude<Cvd, "none">, string> = {
  protan: "0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0",
  deutan: "0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0",
  tritan: "1.256 -0.077 -0.179 0 0  -0.078 0.931 0.148 0 0  0.005 0.691 0.304 0 0  0 0 0 1 0",
  achroma: "0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0",
};
function CvdFilters() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      {Object.entries(CVD_MATRIX).map(([k, m]) => (
        <filter key={k} id={`cvd-${k}`} colorInterpolationFilters="linearRGB"><feColorMatrix type="matrix" values={m} /></filter>
      ))}
    </svg>
  );
}

/* ---------- Sample data ---------- */

const LOOK = {
  top: { size: 45, text: [255, 0, 0, 255], border: [255, 0, 0, 255], bg: [255, 255, 255, 255] } as Style,
  high: { size: 45, text: [255, 255, 255, 255], border: [255, 255, 255, 255], bg: [245, 105, 90, 255] } as Style,
  unique: { size: 45, text: [255, 255, 255, 255], border: [255, 255, 255, 255], bg: [188, 96, 37, 255] } as Style,
  rare: { size: 36, text: [255, 255, 119, 255], border: [255, 255, 119, 200], bg: [0, 0, 0, 220] } as Style,
};

const PRINCIPLES: [string, string][] = [
  ["Loot first", "The player's items are the brightest thing on any screen. The site stays warm and dark so labels, beams and icons carry the color."],
  ["One minute to a good filter", "Every flow has one primary action and sensible defaults. A new player gets a filter without reading anything; an expert can still tune every rule."],
  ["Show, then tell", "Preview before download, before and after for every change. A picture of the loot beats a paragraph about it."],
  ["Credit travels with the filter", "NeverSink's name, the base a filter was forked from and the player who made it stay visible everywhere the filter goes, including print."],
  ["Calm, then delightful", "Quiet layouts, strong hierarchy and one gold accent. Motion is short and purposeful; atmosphere (glow, embers, parchment) lives in headers and empty states, never behind text."],
  ["Everyone can use it", "WCAG 2.2 AA contrast, full keyboard use, visible focus, words or icons next to every color, and no meaning carried by color alone."],
];

/* ---------- Page ---------- */

export default function Design() {
  const [cvd, setCvd] = useState<Cvd>("none");
  const [sample, setSample] = useState("Divine Orb drops in the Ziggurat");
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState<"all" | "primitive" | "semantic" | "component">("all");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOKENS.filter((t) => (tier === "all" || t.tier === tier) && (!q || `${t.path} ${t.css} ${t.value} ${t.resolved} ${t.description}`.toLowerCase().includes(q)));
  }, [query, tier]);

  const typeStyles: [string, string, string, string][] = [
    ["type.hero", "font-display text-display-lg", "Hero", "Home page only"],
    ["type.title", "font-display text-display-md", "Page title", "h1, one per page"],
    ["type.h2", "font-display text-display-xs", "Section heading", "h2, with a lead line under it"],
    ["type.h3", "font-display text-lg", "Box heading", "h3 in a Panel"],
    ["type.body", "text-md text-secondary", "Body", "Every paragraph, 18px / 1.6"],
    ["type.ui", "text-sm text-secondary", "Interface", "Buttons, tabs, inputs, menus"],
    ["type.hint", "text-xs text-tertiary", "Hint", "Captions and fine print"],
    ["type.code", "font-mono text-xs text-secondary", "Filter text", "Show BaseType == \"Divine Orb\""],
  ];

  return (
    <SiteShell>
      <CvdFilters />
      <PageHeader
        kicker="Design system"
        title="How PoE2 Filters looks, and why"
        lead="The principles, colors, type, pieces and flows behind the website and the desktop app. Every value here is read from the design tokens, so this page is always current."
        actions={<Button color="secondary" href="https://github.com/mohamedmoheyeldin/poe2-filters/tree/website-v2/docs/design-system">Read the written guide</Button>}
      >
        <nav aria-label="On this page" className="flex flex-wrap gap-2 pt-2">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="rounded-full border border-secondary px-3 py-1 text-sm text-secondary outline-focus-ring transition hover:border-primary hover:text-primary focus-visible:outline-2">{label}</a>
          ))}
        </nav>
      </PageHeader>

      <Section id="principles" title="Principles" lead="Six rules every page, flow and piece is checked against.">
        <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {PRINCIPLES.map(([t, d], i) => (
            <li key={t}>
              <Panel className="h-full">
                <p className="story-kicker">Principle {i + 1}</p>
                <h3 className="font-display text-lg text-primary">{t}</h3>
                <p className="text-md text-tertiary">{d}</p>
              </Panel>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="brand" title="Brand and story" lead="From one player to another: a free tool, made with care, that respects the game and the people who build filters.">
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="The story">
            <p className="text-md text-secondary">I play Path of Exile 2, and I built PoE2 Filters so a great loot filter is easy to get, easy to understand and always current. It isn't a company. It's free, it stays free, and it's open to anyone who wants to help.</p>
            <p className="text-md text-tertiary">Every page should feel like advice from a friend who has played a lot: short, honest, a little warm.</p>
          </Panel>
          <Panel title="Voice">
            <ul className="flex flex-col gap-2 text-md text-secondary">
              <li><b className="text-primary">I, not we.</b> One person runs this.</li>
              <li><b className="text-primary">Plain words.</b> "Hides junk you'd never pick up", not "optimizes loot visibility".</li>
              <li><b className="text-primary">No invented numbers.</b> Only facts we can show.</li>
              <li><b className="text-primary">Credit first.</b> NeverSink by name, every time his work is used.</li>
            </ul>
          </Panel>
          <Panel title="Logo">
            <div className="flex items-end gap-6 rounded-lg bg-primary p-4">
              <img src="/img/logo-emblem.png" alt="PoE2 Filters emblem" width={64} height={64} className="size-16" />
              <img src="/img/logo-emblem.png" alt="" width={36} height={36} className="size-9" />
              <img src="/img/logo-emblem.png" alt="" width={24} height={24} className="size-6" />
            </div>
            <p className="text-md text-tertiary">Emblem on dark only, at 24, 36 or 64px, with clear space of half its width. Never recolored, stretched, outlined or placed on a busy picture. The name beside it is Cinzel.</p>
          </Panel>
        </div>
      </Section>

      <Section
        id="color"
        title="Color"
        lead="Warm near-black layers, parchment text and one muted gold. Game colors only where they mean something."
        actions={
          <label className="flex items-center gap-2 text-sm text-secondary">
            See it as
            <select value={cvd} onChange={(e) => setCvd(e.target.value as Cvd)} className="rounded-md border border-primary bg-primary px-2 py-1.5 text-sm text-primary outline-focus-ring focus-visible:outline-2">
              {Object.entries(CVD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        }
      >
        <div className="flex flex-col gap-8" style={{ filter: cvd === "none" ? undefined : `url(#cvd-${cvd})` }}>
          <div className="flex flex-col gap-3">
            <h3 className="font-display text-lg text-primary">Layers and text</h3>
            <div className="flex flex-wrap gap-4">{["role.bg", "role.surface", "role.raised", "role.line", "role.line-strong", "role.text", "role.text-2", "role.text-3"].map((p) => <Swatch key={p} path={p} />)}</div>
          </div>
          <div className="flex flex-col gap-3">
            <h3 className="font-display text-lg text-primary">Gold, the one accent</h3>
            <div className="flex flex-wrap gap-4">{["role.brand", "role.brand-solid", "role.brand-text", "role.kicker", "role.focus"].map((p) => <Swatch key={p} path={p} />)}</div>
          </div>
          <div className="flex flex-col gap-3">
            <h3 className="font-display text-lg text-primary">Status and credit</h3>
            <div className="flex flex-wrap gap-4">{["status.success", "status.success-text", "status.warning", "status.error", "status.error-text", "neversink.neversink"].map((p) => <Swatch key={p} path={p} />)}</div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <SourceBadge source="neversink" /><SourceBadge source="poe2filters" />
              <ItemLabel text="Divine Orb" look={LOOK.top} /><ItemLabel text="Chaos Orb" look={LOOK.high} /><ItemLabel text="Heavy Belt" look={LOOK.unique} /><ItemLabel text="Ruby Ring" look={LOOK.rare} />
            </div>
          </div>
          <Ramp name="neutral" />
          <Ramp name="brand" />
        </div>
        <Disclosure title="Contrast: every text and background pair the site uses">
          <p>Checked on every build (WCAG 2.2: 4.5:1 for text, 3:1 for large text and controls). A see-through color is measured over its background.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-tertiary"><tr><th className="py-2 pr-3 font-semibold">Sample</th><th className="pr-3 font-semibold">Use</th><th className="pr-3 font-semibold">Ratio</th><th className="font-semibold">Result</th></tr></thead>
              <tbody>
                {CONTRAST.map((c) => (
                  <tr key={c.fg + c.bg} className="border-t border-secondary">
                    <td className="py-2 pr-3"><span className="inline-block rounded-md px-2.5 py-1 font-semibold" style={{ color: `var(${tok(c.fg).css})`, background: `var(${tok(c.bg).css})` }}>Aa Loot</span></td>
                    <td className="pr-3 text-secondary">{c.label}<br /><span className="font-mono text-xs text-quaternary">{c.fg} on {c.bg}</span></td>
                    <td className="pr-3 font-mono text-secondary">{c.ratio.toFixed(2)}:1</td>
                    <td>{c.pass ? <Badge size="sm" color="success">Passes {c.min}:1</Badge> : <Badge size="sm" color="warning">Below {c.min}:1</Badge>}{c.known && <p className="mt-1 text-xs text-tertiary">{c.known}</p>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Disclosure>
      </Section>

      <Section id="type" title="Typography" lead="Cinzel for titles, Inter for reading and doing, Alegreya SC only inside the game's own labels.">
        <Input label="Try your own words" value={sample} onChange={setSample} className="max-w-md" />
        <div className="flex flex-col divide-y divide-[var(--p2-line)] rounded-xl border border-secondary bg-secondary">
          {typeStyles.map(([p, cls, name, use]) => {
            const t = tok(p);
            return (
              <div key={p} className="grid gap-2 p-5 md:grid-cols-[14rem_1fr] md:items-baseline">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold text-primary">{name}</span>
                  <span className="text-xs text-tertiary">{use}</span>
                  <CopyButton text={`font: var(${t.css});`} label={t.css} />
                </div>
                <p className={cx("min-w-0 break-words", cls, !cls.includes("text-secondary") && !cls.includes("text-tertiary") && "text-primary", p === "type.code" && "rounded-md bg-primary px-3 py-2")}>{p === "type.code" ? `Show BaseType == "${sample}"` : sample}</p>
              </div>
            );
          })}
          <div className="grid gap-2 p-5 md:grid-cols-[14rem_1fr] md:items-center">
            <div className="flex flex-col gap-0.5"><span className="text-sm font-semibold text-primary">Item label</span><span className="text-xs text-tertiary">Previews only, size from the filter</span></div>
            <div><ItemLabel text={sample || "Divine Orb"} look={LOOK.rare} /></div>
          </div>
        </div>
      </Section>

      <Section id="space" title="Space, shape and motion" lead="A 4px grid, two corner sizes and one quick, gentle ease.">
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="Space">
            <ul className="flex flex-col gap-2">
              {TOKENS.filter((t) => t.path.startsWith("space.")).map((t) => (
                <li key={t.path} className="flex items-center gap-3 text-sm">
                  <span className="w-20 font-mono text-tertiary">{t.css.replace("--p2-", "")}</span>
                  <span className="h-3 rounded-sm bg-[var(--p2-brand-solid)]" style={{ width: `var(${t.css})` }} />
                  <span className="text-secondary">{t.value} <span className="text-quaternary">({t.path.split(".")[1]} × 4)</span></span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Corners and depth">
            <div className="flex flex-wrap gap-4">
              {["radius.control", "radius.panel", "radius.pill"].map((p) => (
                <div key={p} className="flex flex-col items-center gap-1.5">
                  <div className="size-16 border border-primary bg-tertiary" style={{ borderRadius: `var(${tok(p).css})` }} />
                  <span className="font-mono text-xs text-tertiary">{p.split(".")[1]} · {tok(p).resolved}</span>
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-4">
              <div className="flex h-16 flex-1 items-center justify-center rounded-xl border border-secondary bg-tertiary text-sm text-secondary" style={{ boxShadow: "var(--p2-shadow-pop)" }}>shadow-pop</div>
              <div className="flex h-16 flex-1 items-center justify-center rounded-xl bg-secondary text-sm text-secondary" style={{ boxShadow: "var(--p2-selected-glow)" }}>selected-glow</div>
            </div>
          </Panel>
          <Panel title="Motion">
            <p className="text-md text-tertiary">{tok("motion.duration").resolved}, {tok("motion.ease").resolved}. Hover the bar. Everything stops for players who ask for reduced motion.</p>
            <div className="group mt-2 h-10 rounded-lg border border-secondary bg-primary p-1">
              <div className="h-full w-1/4 rounded-md bg-[var(--p2-brand-solid)] transition-[width] duration-[var(--p2-duration)] ease-[var(--p2-ease)] group-hover:w-full motion-reduce:transition-none" />
            </div>
          </Panel>
        </div>
      </Section>

      <Section id="components" title="Components" lead="The shared pieces. Build a page from these before making anything new." actions={<Button color="secondary" size="sm" href="/design-system">Open the full workbench</Button>}>
        <h3 className="font-display text-xl text-primary">The standard section</h3>
        <p className="max-w-3xl text-md text-tertiary">Every section looks like the guide's strictness picker: a centered heading with its gold rule and lead, then a gold-bordered Panel. Inside it, labeled controls sit in an even grid, the result line is centered and the buttons are centered under it. Section and Panel do this by themselves; a form that needs a straight edge uses <code>align="start"</code>.</p>
        <Panel tone="brand">
          <div className="grid gap-4 md:grid-cols-3">
            <NativeSelect label="Where are you?" value="maps" onChange={() => {}} options={[{ label: "Early maps", value: "maps" }]} />
            <NativeSelect label="Roughly how much are your items worth?" value="2" onChange={() => {}} options={[{ label: "1 to 5 Divine Orbs", value: "2" }]} />
            <NativeSelect label="Strictness" value="" onChange={() => {}} options={[{ label: "Recommended: Semi-Strict", value: "" }]} />
          </div>
          <p className="mt-4 text-md text-secondary">Start with <b className="text-primary">Semi-Strict</b>. The result of the controls, in one centered line.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button size="md">The one main action</Button>
            <Button size="md" color="secondary">Another way</Button>
          </div>
        </Panel>
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Buttons: one gilded primary per view">
            <div className="flex flex-wrap items-center gap-3">
              <Button>Get a filter</Button>
              <Button color="secondary">Preview</Button>
              <Button color="tertiary">Cancel</Button>
              <Button color="link-color">Read more</Button>
            </div>
          </Panel>
          <Panel title="Tags and badges">
            <div className="flex flex-wrap items-center gap-2">
              <SourceBadge source="neversink" />
              <Badge color="brand">Custom filter by poe2filters.com</Badge>
              <Badge color="gray">Leveling</Badge>
              <Badge color="success">Up to date</Badge>
              <Badge color="warning">1 change needs a look</Badge>
            </div>
          </Panel>
          <Panel title="Panel: a forged plate" tone="brand">
            <p className="text-md text-secondary">12px corners, a gold 1px border, lit slightly from above with a soft drop. A tone (brand, warning, error) only for notices; boxes that are links lift on hover.</p>
          </Panel>
          <Disclosure title="Disclosure: a question that opens">
            <p>Same box as a Panel, for FAQs and details most players don't need.</p>
          </Disclosure>
        </div>
      </Section>

      <Section id="dos" title="Do and don't" lead="The mistakes that make a page feel off, side by side.">
        <div className="flex flex-col gap-6">
          <DoDont
            doText="One gold primary button. Everything else is secondary or a link."
            dontText="Several gold buttons competing: the player can't tell what to do next."
            good={<div className="flex gap-3"><Button>Download</Button><Button color="secondary">Customize</Button></div>}
            bad={<div className="flex gap-3"><Button>Download</Button><Button>Customize</Button><Button>Share</Button></div>}
          />
          <DoDont
            doText="Status in words with its color: the meaning survives color blindness and grayscale."
            dontText="A red or green dot alone. One player in twelve can't tell them apart."
            good={<div className="flex gap-2"><Badge color="success">✓ Up to date</Badge><Badge color="error">✗ Couldn't update</Badge></div>}
            bad={<div className="flex gap-4"><span className="size-4 rounded-full bg-[var(--p2-success)]" /><span className="size-4 rounded-full bg-[var(--p2-error)]" /></div>}
          />
          <DoDont
            doText="Keep the game's colors for loot. The page stays neutral so labels pop."
            dontText="Bright game colors on interface chrome: buttons start to look like loot."
            good={<div className="flex items-center gap-3"><ItemLabel text="Divine Orb" look={LOOK.top} /><Button color="secondary" size="sm">Edit tier</Button></div>}
            bad={<div className="flex items-center gap-3"><ItemLabel text="Divine Orb" look={LOOK.top} /><button type="button" className="rounded-md bg-[rgb(255,0,0)] px-3 py-1.5 text-sm font-semibold text-white">Edit tier</button></div>}
          />
          <DoDont
            doText="Cinzel for titles only; reading text in Inter at 18px."
            dontText="Paragraphs in Cinzel caps: slow to read and shouty."
            good={<div className="max-w-sm"><p className="font-display text-lg text-primary">Strictness</p><p className="text-md text-secondary">How much is hidden. Start with Regular.</p></div>}
            bad={<p className="max-w-sm font-display text-md tracking-widest text-secondary uppercase">How much is hidden. Start with Regular and go stricter as you level.</p>}
          />
        </div>
      </Section>

      <Section id="flows" title="Flows and wireframes" lead="The key journeys at low fidelity. The live pages are the working prototype of each one.">
        <div className="flex flex-col gap-6">
          {[
            ["get-a-filter", "Get a filter", "/editor"],
            ["browse-and-share", "Find, customize and share", "/filters"],
            ["desktop-app", "Stay up to date with the app", "/desktop"],
            ["page-anatomy", "Page anatomy", "/about"],
          ].map(([id, name, live]) => (
            <figure key={id} className="flex flex-col gap-2">
              <div className="overflow-x-auto rounded-xl border border-secondary">
                <img src={`/img/design/flow-${id}.svg`} alt={`Wireframe: ${name}`} loading="lazy" className="block h-auto max-w-none min-w-[48rem] md:max-w-full md:min-w-0" />
              </div>
              <figcaption className="text-sm text-tertiary">{name}. <a className="text-brand-secondary underline hover:text-primary" href={live}>Try it live</a></figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section id="print" title="Print and sharing" lead="Any page prints as clean ink on white. A filter also fits on one card, for a link preview, a stream overlay or paper." actions={<Button color="secondary" size="sm" iconLeading={Printer} onClick={() => window.print()}>Print this page</Button>}>
        <div className="grid gap-6 lg:grid-cols-[auto_1fr] lg:items-start">
          <FilterPrintCard
            f={{
              name: "Deadeye Leveling, Soft",
              by: "Exile#1234",
              credit: "Forked from NeverSink's Regular",
              tags: ["Ranger", "Deadeye", "Leveling", "Soft"],
              labels: [{ text: "Divine Orb", look: LOOK.top }, { text: "Exalted Orb", look: LOOK.high }, { text: "Heavy Belt", look: LOOK.unique }],
              url: "poe2filters.com/f/deadeye-leveling-soft",
            }}
          />
          <Panel title="What print does">
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-md text-secondary">
              <li>White paper, near-black ink, the gold darkened so it survives a grayscale printer.</li>
              <li>Header, menus, buttons and the skip link are left off; the footer credit stays.</li>
              <li>Links print their address after the text.</li>
              <li>Boxes, cards and previews never split across pages.</li>
              <li>Item labels keep the filter's own colors: that is the filter.</li>
            </ul>
          </Panel>
        </div>
      </Section>

      <Section id="app" title="Desktop app" lead="Same family, a game-menu mood: darker stone, brighter gold and a serif voice, so it feels at home next to the game.">
        <div className="flex flex-wrap gap-4">{TOKENS.filter((t) => t.app && t.type === "color").map((t) => <Swatch key={t.path} path={t.path} />)}</div>
        <p className="mx-auto max-w-3xl text-center text-md text-tertiary">The app reads <code className="font-mono text-sm">ui/tokens.css</code>, built from the same source as this site. Its own tier lives under <code className="font-mono text-sm">app</code> in the component tokens; moving it onto the site's roles is the next step.</p>
      </Section>

      <Section id="tokens" title="Every token" lead={`${TOKENS.length} tokens in three tiers. Search by name, value or use; click a name to copy it.`} last>
        <div className="flex flex-wrap items-end gap-3">
          <Input label="Search" value={query} onChange={setQuery} placeholder="gold, 18px, panel…" className="w-72" />
          <div role="group" aria-label="Tier" className="flex gap-1 rounded-lg border border-secondary p-1">
            {(["all", "primitive", "semantic", "component"] as const).map((t) => (
              <button key={t} type="button" aria-pressed={tier === t} onClick={() => setTier(t)} className={cx("rounded-md px-3 py-1.5 text-sm font-semibold capitalize outline-focus-ring focus-visible:outline-2", tier === t ? "bg-tertiary text-primary" : "text-tertiary hover:text-secondary")}>{t}</button>
            ))}
          </div>
          <a className="pb-2 text-sm text-brand-secondary underline hover:text-primary" href={SOURCE}>Edit the source</a>
        </div>
        <div className="overflow-x-auto rounded-xl border border-secondary">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="bg-secondary text-tertiary"><tr><th className="p-3 font-semibold">Token</th><th className="p-3 font-semibold">CSS</th><th className="p-3 font-semibold">Value</th><th className="p-3 font-semibold">Use</th></tr></thead>
            <tbody>
              {shown.map((t) => (
                <tr key={t.path} id={`t-${t.path}`} className="border-t border-secondary align-top">
                  <td className="p-3"><span className="font-mono text-secondary">{t.path}</span><br /><span className="text-xs text-quaternary">{t.tier} · {t.type}</span></td>
                  <td className="p-3"><CopyButton text={`var(${t.css})`} label={t.css} /></td>
                  <td className="p-3">
                    <span className="flex items-center gap-2">
                      {t.type === "color" && <span className="size-4 shrink-0 rounded border border-primary" style={{ background: t.resolved }} />}
                      <span className="font-mono text-xs break-all text-secondary">{t.resolved}</span>
                    </span>
                    {t.alias && <a href={`#t-${t.alias}`} className="font-mono text-xs text-quaternary hover:text-secondary">→ {t.alias}</a>}
                  </td>
                  <td className="p-3 text-tertiary">{t.description}{t.aliasedBy.length > 0 && <span className="block text-xs text-quaternary">Used by {t.aliasedBy.join(", ")}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <p className="p-6 text-center text-md text-tertiary">No token matches "{query}".</p>}
        </div>
      </Section>
    </SiteShell>
  );
}
