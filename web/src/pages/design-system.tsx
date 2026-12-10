/**
 * /design-system (hidden): every token, every Untitled UI component we use, and every custom
 * PoE2 component in its states. Screenshotted for visual regression checks.
 */
import { useState } from "react";
import { Download01, Plus, SearchLg, Settings01 } from "@untitledui/icons";
import type { CustomRule } from "@filter/recipe";
import type { Style } from "@filter/style";
import { COLORS, SHAPES } from "@filter/style";
import type { Strictness } from "@shared/lists";
import { Badge, BadgeWithDot } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { ProgressBar } from "@/components/base/progress-indicators/progress-indicators";
import { RadioButton, RadioGroup } from "@/components/base/radio-buttons/radio-buttons";
import { NativeSelect } from "@/components/base/select/select-native";
import { Slider } from "@/components/base/slider/slider";
import { TextArea } from "@/components/base/textarea/textarea";
import { Toggle } from "@/components/base/toggle/toggle";
import { Tooltip, TooltipTrigger } from "@/components/base/tooltip/tooltip";
import { Tab, TabList, TabPanel, Tabs } from "@/components/application/tabs/tabs";
import { Dialog, DialogTrigger, Modal, ModalOverlay } from "@/components/application/modals/modal";
import { LoadingIndicator } from "@/components/application/loading-indicator/loading-indicator";
import { BeamEffect, ItemLabel, MinimapIcon } from "@/components/poe2/item-label";
import { ColorPicker } from "@/components/poe2/color-picker";
import { SoundPicker, SoundPlayButton } from "@/components/poe2/sound-picker";
import { BACKGROUNDS, LootPreview, type PreviewItem } from "@/components/poe2/loot-preview";
import { TierEditor, type TierRow } from "@/components/poe2/tier-editor";
import { RuleCard } from "@/components/poe2/rule-card";
import { DiffView, FilterCard, FilterCardSkeleton, RatingStars, ReportButton, TierListBoard, type FilterCardData } from "@/components/poe2/community";
import { ClassAscendancyPicker, GameStagePicker, StrictnessSelector, UpdatePrompt } from "@/components/poe2/pickers";

const S_TIER: Style = { size: 45, text: [255, 0, 0, 255], border: [255, 0, 0, 255], bg: [255, 255, 255, 255], sound: { id: "6", vol: 300 }, effect: { color: "Red", temp: false }, icon: { size: 0, color: "Red", shape: "Star" } };
const A_TIER: Style = { size: 45, text: [255, 255, 255, 255], border: [255, 255, 255, 255], bg: [245, 105, 90, 255], sound: { id: "1", vol: 300 }, effect: { color: "Red", temp: false }, icon: { size: 0, color: "Red", shape: "Circle" } };
const C_TIER: Style = { size: 42, text: [0, 0, 0, 255], border: [0, 0, 0, 255], bg: [245, 139, 87, 255], sound: { id: "2", vol: 300 }, effect: { color: "White", temp: false }, icon: { size: 1, color: "Yellow", shape: "Circle" } };
const UNIQUE: Style = { size: 45, text: [255, 255, 255, 255], border: [255, 255, 255, 255], bg: [188, 96, 37, 255], effect: { color: "Brown", temp: false }, icon: { size: 0, color: "Brown", shape: "Star" } };
const RARE: Style = { size: 36, text: [255, 255, 119, 255], border: [255, 255, 119, 200], bg: [0, 0, 0, 220] };
const MAGIC: Style = { size: 32, text: [136, 136, 255, 255] };
const PLAIN: Style = { size: 32 };
const HIDDEN: Style = { size: 18, hide: true };

const SAMPLE_ITEMS: PreviewItem[] = [
  { key: "1", text: "Mirror of Kalandra", look: S_TIER },
  { key: "2", text: "Divine Orb", look: S_TIER },
  { key: "3", text: "Chaos Orb", look: A_TIER },
  { key: "4", text: "Exalted Orb", look: C_TIER },
  { key: "5", text: "Heavy Belt", look: UNIQUE },
  { key: "6", text: "Ruby Ring", look: RARE },
  { key: "7", text: "Iron Ring", look: MAGIC },
  { key: "8", text: "Scroll of Wisdom", look: PLAIN },
  { key: "9", text: "Rusted Spear", look: HIDDEN },
];

const CARD: FilterCardData = {
  id: "flt_demo000001", slug: "deadeye-bow-leveling-soft", name: "Deadeye Leveling - Bonfire", description: "Clean leveling filter for bow builds. Louder exalts, quieter shards.", author: "Exile#1234",
  classes: ["Ranger"], ascendancies: ["Deadeye"], purpose: ["leveling"], strictness: "soft", downloads: 1284, rating: 4.4, ratingCount: 37,
  diffSummary: [{ area: "Currency", change: "Exalted Orb moved from C tier to A tier" }, { area: "Currency", change: "S tier: sound changed" }, { area: "Custom rules", change: "Shows Bows, Quivers" }],
  preview: [{ text: "Divine Orb", look: S_TIER }, { text: "Exalted Orb", look: { ...C_TIER, bg: [245, 105, 90, 255] } }, { text: "Heavy Belt", look: UNIQUE }],
};

function Section({ id, title, children, note }: { id: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex flex-col gap-4 border-t border-secondary pt-8">
      <div>
        <h2 className="font-display text-display-xs text-primary">{title}</h2>
        {note && <p className="mt-1 text-sm text-tertiary">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-medium tracking-wide text-tertiary uppercase">{label}</p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

const swatch = (name: string, varName: string) => (
  <div key={varName} className="flex w-28 flex-col gap-1">
    <div className="h-12 rounded-lg border border-secondary" style={{ background: `var(${varName})` }} />
    <span className="text-xs text-secondary">{name}</span>
    <span className="font-mono text-[10px] text-tertiary">{varName.replace("--color-", "")}</span>
  </div>
);

export default function DesignSystem() {
  const [rule, setRule] = useState<CustomRule>({ id: "demo", on: true, name: "Exalts stand out", action: "Show", conds: ['BaseType == "Exalted Orb"', "StackSize >= lots"], style: A_TIER, cont: false });
  const [rows, setRows] = useState<TierRow[]>([
    { id: "s", name: "S tier", look: S_TIER, items: ["Divine Orb", "Mirror of Kalandra"] },
    { id: "a", name: "A tier", look: A_TIER, items: ["Chaos Orb", "Orb of Annulment"], moved: ["Chaos Orb"] },
    { id: "c", name: "C tier", look: C_TIER, items: ["Exalted Orb", "Orb of Alchemy"] },
    { id: "e", name: "E tier (hidden)", look: { ...PLAIN, hide: true }, items: [] },
  ]);
  const [stage, setStage] = useState("campaign");
  const [strict, setStrict] = useState<Strictness>("regular");
  const [cls, setCls] = useState<{ c: string; a: string | null }>({ c: "Ranger", a: "Deadeye" });
  const [rating, setRating] = useState<number | null>(4);
  const [color, setColor] = useState<Style["bg"]>([245, 105, 90, 255]);
  const [sound, setSound] = useState<Style["sound"]>({ id: "6", vol: 300 });
  const [bg, setBg] = useState("cave");

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-10 md:px-8">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold text-brand-secondary">PoE2 Filters</p>
        <h1 className="font-display text-display-md text-primary">Design system</h1>
        <p className="max-w-2xl text-md text-tertiary">Tokens, Untitled UI components (free, MIT) and the PoE2 components, in every state. Not linked from the site.</p>
      </header>

      <Section id="tokens" title="Colors" note="Warm near-black layers, muted bronze accent, parchment text. Game colors only where they carry meaning.">
        <Row label="Neutral (warm)">{[25, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => swatch(String(n), `--color-neutral-${n}`))}</Row>
        <Row label="Brand (bronze / gold)">{[50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => swatch(String(n), `--color-brand-${n}`))}</Row>
        <Row label="Status">{["success", "warning", "error", "info"].map((s) => swatch(s, `--color-${s}-500`))}</Row>
        <Row label="Rarity">{["normal", "magic", "rare", "unique", "currency", "gem"].map((r) => swatch(r, `--color-rarity-${r}`))}</Row>
        <Row label="Beams and map icons">{COLORS.map((c) => swatch(c, `--color-beam-${c.toLowerCase()}`))}</Row>
      </Section>

      <Section id="type" title="Type" note="Cinzel for page titles and section headings only; Inter for everything else; Alegreya SC for in-game label previews.">
        <p className="font-display text-display-lg text-primary">Path of Exile 2 filters</p>
        <p className="font-display text-display-xs text-primary">Section heading</p>
        <p className="text-lg text-primary">Body large. A new player should get a good filter in under a minute.</p>
        <p className="text-md text-secondary">Body. An expert should be able to tune every rule.</p>
        <p className="text-sm text-tertiary">Small, secondary text.</p>
        <ItemLabel text="Label preview font" look={RARE} />
      </Section>

      <Section id="buttons" title="Buttons">
        <Row label="Colors">
          <Button>Primary</Button>
          <Button color="secondary">Secondary</Button>
          <Button color="tertiary">Tertiary</Button>
          <Button color="link-color">Link</Button>
          <Button color="primary-destructive">Destructive</Button>
        </Row>
        <Row label="Sizes and icons">
          <Button size="sm" iconLeading={Download01}>Download</Button>
          <Button size="md" iconLeading={Plus}>New filter</Button>
          <Button size="lg" color="secondary" iconLeading={Settings01}>Settings</Button>
          <Button size="xl">Get your filter</Button>
        </Row>
        <Row label="States">
          <Button isDisabled>Disabled</Button>
          <Button isLoading>Saving</Button>
          <Button color="secondary" isDisabled>Disabled</Button>
        </Row>
      </Section>

      <Section id="forms" title="Form controls">
        <div className="grid gap-6 md:grid-cols-2">
          <Input label="Filter name" placeholder="Deadeye Leveling" hint="3 to 64 characters" />
          <Input label="Search" icon={SearchLg} placeholder="Search filters, authors or items" />
          <Input label="With an error" isInvalid hint="Give it a name" defaultValue="x" />
          <Input label="Disabled" isDisabled defaultValue="Can't change" />
          <NativeSelect label="Purpose" options={[{ label: "Leveling", value: "leveling" }, { label: "Mapping", value: "mapping" }]} />
          <TextArea label="Description" placeholder="What's it for, what's special?" rows={3} />
        </div>
        <Row label="Checkbox, toggle, radio">
          <Checkbox label="Shown" defaultSelected />
          <Checkbox label="Unchecked" />
          <Checkbox label="Disabled" isDisabled />
          <Toggle label="Keep my filters updated" defaultSelected />
          <Toggle label="Off" />
          <RadioGroup aria-label="Strictness" defaultValue="soft" className="flex-row gap-4">
            <RadioButton value="soft" label="I Bonfire" />
            <RadioButton value="strict" label="IV Torch" />
          </RadioGroup>
        </Row>
        <div className="w-80"><Slider aria-label="Area level" minValue={1} maxValue={100} defaultValue={65} labelPosition="bottom" labelFormatter={(v) => `Area level ${v}`} /></div>
        <div className="w-80"><ProgressBar value={64} labelPosition="right" /></div>
      </Section>

      <Section id="feedback" title="Badges, tooltips, tabs, modal, loading">
        <Row label="Badges">
          <Badge color="brand">Deadeye</Badge>
          <Badge color="gray">Leveling</Badge>
          <Badge color="purple">Skin</Badge>
          <BadgeWithDot color="success">Up to date</BadgeWithDot>
          <BadgeWithDot color="warning">Needs attention</BadgeWithDot>
          <BadgeWithDot color="error">Failed</BadgeWithDot>
        </Row>
        <Row label="Tooltip">
          <Tooltip title="Moves the item to another tier" description="Your moves stay when the filter updates."><TooltipTrigger><Button color="secondary" size="sm">Hover me</Button></TooltipTrigger></Tooltip>
        </Row>
        <Tabs>
          <TabList type="button-border" items={[{ id: "a", label: "Presets" }, { id: "b", label: "Tier lists" }, { id: "c", label: "Cosmetic" }]}>{(t) => <Tab {...t} />}</TabList>
          <TabPanel id="a" className="pt-3 text-sm text-secondary">Presets panel</TabPanel>
          <TabPanel id="b" className="pt-3 text-sm text-secondary">Tier lists panel</TabPanel>
          <TabPanel id="c" className="pt-3 text-sm text-secondary">Cosmetic panel</TabPanel>
        </Tabs>
        <Row label="Modal and loading">
          <DialogTrigger>
            <Button color="secondary">Open modal</Button>
            <ModalOverlay isDismissable>
              <Modal>
                <Dialog>
                  {({ close }) => (
                    <div className="flex max-w-md flex-col gap-3 rounded-xl bg-primary p-6 ring-1 ring-secondary">
                      <h3 className="text-lg font-semibold text-primary">Publish your filter?</h3>
                      <p className="text-sm text-secondary">Everyone can see and download it. You can publish new versions any time.</p>
                      <div className="flex justify-end gap-2"><Button color="secondary" onClick={close}>Cancel</Button><Button onClick={close}>Publish</Button></div>
                    </div>
                  )}
                </Dialog>
              </Modal>
            </ModalOverlay>
          </DialogTrigger>
          <LoadingIndicator type="line-spinner" size="sm" label="Loading filters" />
        </Row>
      </Section>

      <Section id="labels" title="ItemLabel, MinimapIcon, BeamEffect" note="Click a label with a sound to hear its (approximate) alert.">
        <Row label="Labels">
          {SAMPLE_ITEMS.map((i) => <ItemLabel key={i.key} text={i.text} look={i.look} playSound />)}
        </Row>
        <Row label="Minimap icons (every shape, three sizes)">
          {SHAPES.map((s) => (
            <span key={s} className="flex items-center gap-1" title={s}>
              <MinimapIcon icon={{ shape: s, color: "Yellow", size: 0 }} px={20} />
              <MinimapIcon icon={{ shape: s, color: "Cyan", size: 1 }} px={16} />
              <MinimapIcon icon={{ shape: s, color: "Purple", size: 2 }} px={12} />
            </span>
          ))}
        </Row>
        <Row label="Beams (every color, normal and short)">
          <div className="flex flex-wrap gap-6 rounded-lg bg-[#1b1d22] px-6 pt-16 pb-4">
            {COLORS.map((c) => (
              <span key={c} className="relative inline-flex flex-col items-center text-xs text-white">
                <span className="relative h-4 w-10"><BeamEffect color={c} /></span>{c}
              </span>
            ))}
            <span className="relative inline-flex flex-col items-center text-xs text-white"><span className="relative h-4 w-10"><BeamEffect color="Red" temp /></span>Short</span>
          </div>
        </Row>
      </Section>

      <Section id="sound-color" title="SoundPicker, SoundPlayButton, ColorPicker">
        <SoundPicker value={sound} onChange={setSound} />
        <Row label="Play buttons"><SoundPlayButton sound={{ id: "3", vol: 200 }} /><SoundPlayButton sound={null} /></Row>
        <div className="grid gap-6 md:grid-cols-3">
          <ColorPicker label="Background" alpha value={color} onChange={setColor} />
          <ColorPicker label="Border (off)" value={null} onChange={() => {}} />
          <ColorPicker label="Disabled" value={[255, 255, 255, 255]} onChange={() => {}} isDisabled />
        </div>
      </Section>

      <Section id="preview" title="LootPreview" note="Every background, plus loading and empty states.">
        <LootPreview items={SAMPLE_ITEMS} background={bg} onBackgroundChange={setBg} showHidden />
        <div className="grid gap-4 md:grid-cols-2">
          <LootPreview compact background="snow" items={SAMPLE_ITEMS.slice(0, 5)} />
          <LootPreview compact background="fight" items={SAMPLE_ITEMS.slice(0, 5)} />
          <LootPreview compact background="desert" items={[]} isLoading />
          <LootPreview compact background="woods" items={[]} emptyText="This filter hides everything here." />
        </div>
        <p className="text-xs text-tertiary">Backgrounds: {Object.values(BACKGROUNDS).map((b) => b.name).join(", ")}.</p>
      </Section>

      <Section id="tiers" title="TierEditor" note="Drag an item to another tier, or use its small menu (keyboard and touch).">
        <TierEditor
          rows={rows}
          onMove={(item, to) => setRows((rs) => rs.map((r) => ({ ...r, items: r.id === to ? [...r.items.filter((x) => x !== item), item] : r.items.filter((x) => x !== item), moved: r.id === to ? [...(r.moved ?? []), item] : r.moved })))}
          onToggle={(id, shown) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, look: { ...r.look, hide: !shown } } : r)))}
        />
        <TierEditor rows={rows.slice(0, 1)} onMove={() => {}} onToggle={() => {}} isDisabled />
        <TierEditor rows={[]} onMove={() => {}} onToggle={() => {}} />
      </Section>

      <Section id="rules" title="RuleCard" note="Conditions are checked with the same validator the server uses.">
        <RuleCard rule={rule} onChange={setRule} onDelete={() => {}} onMove={() => {}} isFirst />
      </Section>

      <Section id="community" title="FilterCard, RatingStars, ReportButton, DiffView, TierListBoard">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FilterCard f={CARD} href="#" onDownload={() => {}} />
          <FilterCard f={{ ...CARD, id: "2", name: "Witch Minions - Torch", author: "Necro#9", ascendancies: [], classes: ["Witch"], rating: null, ratingCount: 0, downloads: 3, preview: undefined, kind: "skin" }} href="#" />
          <FilterCardSkeleton />
          <FilterCardSkeleton />
        </div>
        <Row label="Ratings">
          <RatingStars value={rating} count={12} onRate={setRating} />
          <RatingStars value={3.6} count={128} />
          <RatingStars value={null} count={0} />
          <RatingStars value={4} onRate={() => {}} isDisabled />
          <ReportButton onReport={async () => {}} />
        </Row>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-secondary bg-secondary p-4"><DiffView lines={CARD.diffSummary} base="Emberforge Bonfire" /></div>
          <div className="rounded-xl border border-secondary bg-secondary p-4"><DiffView lines={[]} /></div>
          <TierListBoard title="Top 10 · Ranger" items={[CARD, { ...CARD, id: "x", name: "Pathfinder Poison" }]} hrefOf={() => "#"} />
          <TierListBoard title="Trending this week" items={[]} hrefOf={() => "#"} />
        </div>
      </Section>

      <Section id="setup" title="StrictnessSelector, ClassAscendancyPicker, GameStagePicker, UpdatePrompt">
        <GameStagePicker value={stage} onChange={(id, s) => { setStage(id); setStrict(s); }} />
        <StrictnessSelector value={strict} onChange={setStrict} />
        <ClassAscendancyPicker cls={cls.c} ascendancy={cls.a} onChange={(c, a) => setCls({ c, a })} />
        <UpdatePrompt version="0.3.0" notes={["Community filters in the app", "Faster updates"]} onUpdate={() => {}} onLater={() => {}} />
      </Section>
    </main>
  );
}
