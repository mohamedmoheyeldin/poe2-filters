/**
 * "Install with the app": opens the desktop app with this filter, where the player confirms and it
 * installs (and, with Adaptive Filtering, keeps it fitted). Only on Windows, Mac and Linux
 * computers; phones and consoles never see it. The link and the flow live in @shared/app-link.
 */
import { useState } from "react";
import { Monitor01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { canInstallWithApp, installWithApp, openInApp } from "@shared/app-link";

type Size = "sm" | "md" | "lg" | "xl";
type Color = "primary" | "secondary" | "tertiary";

export function InstallWithApp({ link, size = "lg", color = "primary", disabled = false, open = openInApp }: Readonly<{
  /** The poe2filters:// link (made when pressed: a share code can take a moment), or null when the app can't take it. */
  link: () => string | null | Promise<string | null>;
  size?: Size;
  color?: Color;
  disabled?: boolean;
  /** How the link is opened (tests pass their own). */
  open?: typeof openInApp;
}>) {
  const [note, setNote] = useState<{ text: string; unsure?: boolean } | null>(null);
  if (!canInstallWithApp()) return null;
  const press = async () => installWithApp(await link(), (text) => setNote({ text }), () => setNote({ text: "", unsure: true }), open);
  return (
    <>
      <Button size={size} color={color} iconLeading={Monitor01} isDisabled={disabled} onClick={() => void press()}>Install with the app</Button>
      {note && (
        <output className="block w-full text-center text-sm text-tertiary">
          {note.unsure
            ? <>Didn't open? <a className="underline hover:text-secondary" href="/desktop">Get the free desktop app</a> for Windows, Mac or Linux, then press this again.</>
            : note.text}
        </output>
      )}
    </>
  );
}
