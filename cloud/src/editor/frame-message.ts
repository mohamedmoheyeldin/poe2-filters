/**
 * A message for the preview frame can be a function that makes it, so the work (running every item
 * through the filter) waits until the frame has loaded. No DOM here: tested in test/editor-shell.test.ts.
 */
export type FrameMessage = unknown;

/** The message itself once the frame can take it (`ready`); until then the function is kept as it is. */
export function messageWhen(ready: boolean, msg: FrameMessage): FrameMessage {
  return ready && typeof msg === "function" ? (msg as () => unknown)() : msg;
}
