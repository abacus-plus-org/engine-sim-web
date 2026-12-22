import { create } from "zustand";

/** Standard button order; browsers use it for controllers they recognise. */
export const Btn = {
  south: 0,
  east: 1,
  west: 2,
  north: 3,
  l1: 4,
  r1: 5,
  l2: 6,
  r2: 7,
  select: 8,
  start: 9,
  l3: 10,
  r3: 11,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
  home: 16,
  touchpad: 17,
} as const;

export type PadInput = {
  /** 0–1 per button, in the standard order. */
  buttons: number[];
  leftX: number;
  leftY: number;
  rightX: number;
  rightY: number;
};

type Family = "playstation" | "xbox" | "nintendo" | "generic";

export type PadInfo = {
  name: string;
  family: Family;
  /** False when the browser doesn't know the layout, so buttons may be swapped. */
  recognised: boolean;
};

type GamepadState = {
  pad: PadInfo | null;
  /** While testing, the controller lights up the menu but doesn't drive the engine. */
  testing: boolean;
  setTesting: (testing: boolean) => void;
};

export const useGamepadInfo = create<GamepadState>((set) => ({
  pad: null,
  testing: false,
  setTesting: (testing) => set({ testing }),
}));

export const gamepadsSupported = () => typeof navigator.getGamepads === "function";

// ---------------------------------------------------------------------------
// Names and button labels
// ---------------------------------------------------------------------------

function describe(pad: Gamepad): PadInfo {
  const id = pad.id;
  const family: Family = /054c|playstation|dualsense|dualshock|^wireless controller/i.test(id)
    ? "playstation"
    : /045e|xbox|xinput/i.test(id)
      ? "xbox"
      : /057e|nintendo|joy-con|pro controller/i.test(id)
        ? "nintendo"
        : "generic";
  // Chrome: "Name (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)"; Firefox: "054c-0ce6-Name".
  const name = id
    .replace(/\s*\((?:STANDARD GAMEPAD|Vendor:).*$/i, "")
    .replace(/^[0-9a-f]{3,4}-[0-9a-f]{3,4}-/i, "")
    .trim();
  return { name: name || "Controller", family, recognised: pad.mapping === "standard" };
}

const LABELS: Record<Family, Partial<Record<keyof typeof Btn, string>>> = {
  playstation: {
    south: "✕",
    east: "○",
    west: "□",
    north: "△",
    l1: "L1",
    r1: "R1",
    l2: "L2",
    r2: "R2",
    start: "Options",
    r3: "R3",
  },
  xbox: {
    south: "A",
    east: "B",
    west: "X",
    north: "Y",
    l1: "LB",
    r1: "RB",
    l2: "LT",
    r2: "RT",
    start: "Menu",
    r3: "RS",
  },
  nintendo: {
    south: "B",
    east: "A",
    west: "Y",
    north: "X",
    l1: "L",
    r1: "R",
    l2: "ZL",
    r2: "ZR",
    start: "+",
    r3: "R stick",
  },
  generic: {
    south: "A",
    east: "B",
    west: "X",
    north: "Y",
    l1: "L1",
    r1: "R1",
    l2: "L2",
    r2: "R2",
    start: "Start",
    r3: "R3",
  },
};

export const buttonLabel = (button: keyof typeof Btn, family: Family) =>
  LABELS[family][button] ?? button;

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

const PRESSED = 0.5;
/** Frames an axis must rest at -1 before it counts as a trigger (about a second). */
const REST_FRAMES = 60;

let activeIndex = -1;
let latest: PadInput | null = null;
/** Unrecognised pads may report triggers as axes that rest at -1. */
const restFrames = new Map<number, number>();

/** Most recent reading, for display. */
export const latestInput = () => latest;

export const isDown = (input: PadInput, button: number) => (input.buttons[button] ?? 0) > PRESSED;

function pickPad(): Gamepad | null {
  const pads = (navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p?.connected);
  const current = pads.find((p) => p.index === activeIndex);
  // The controller used last wins, so idle devices never block a real one.
  const pressed = pads.find((p) => p !== current && p.buttons.some((b) => b.pressed));
  const idle = !current?.buttons.some((b) => b.pressed);
  return (idle ? pressed : null) ?? current ?? pads[0] ?? null;
}

/** Reads the controller in use. Call once per frame. */
export function pollGamepad(): PadInput | null {
  const pad = pickPad();
  if (!pad) {
    if (activeIndex !== -1) useGamepadInfo.setState({ pad: null });
    activeIndex = -1;
    latest = null;
    restFrames.clear();
    return null;
  }
  if (pad.index !== activeIndex || !useGamepadInfo.getState().pad) {
    activeIndex = pad.index;
    restFrames.clear();
    useGamepadInfo.setState({ pad: describe(pad) });
  }

  const buttons = pad.buttons.map((b) => Math.max(b.value, b.pressed ? 1 : 0));
  // Analog triggers can report "pressed" early; trust their position instead.
  for (const i of [Btn.l2, Btn.r2]) buttons[i] = pad.buttons[i]?.value ?? 0;
  if (pad.mapping !== "standard") {
    for (const axis of [4, 5]) {
      const v = pad.axes[axis];
      if (v === undefined) continue;
      const rested = restFrames.get(axis) ?? 0;
      if (rested < REST_FRAMES) restFrames.set(axis, v < -0.9 ? rested + 1 : 0);
      else buttons[Btn.r2] = Math.max(buttons[Btn.r2], (v + 1) / 2);
    }
  }
  const [leftX = 0, leftY = 0, rightX = 0, rightY = 0] = pad.axes;
  latest = { buttons, leftX, leftY, rightX, rightY };
  return latest;
}
