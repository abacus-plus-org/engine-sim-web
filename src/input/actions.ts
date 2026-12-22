import { Btn, isDown, type PadInput } from "./gamepad";

export const STICK_SHIFT = 0.6;
export const DEAD_ZONE = 0.1;

type Control = keyof typeof Btn | "leftStick" | "rightStickUp" | "rightStickDown";

export type Action = { label: string; control: Control };

/** What each control does, in the order shown in the Controls menu. */
export const ACTIONS: Action[] = [
  { label: "Throttle", control: "r2" },
  { label: "Clutch", control: "l2" },
  { label: "Ignition", control: "l1" },
  { label: "Starter (hold)", control: "r1" },
  { label: "Shift up", control: "rightStickUp" },
  { label: "Shift down", control: "rightStickDown" },
  { label: "Neutral", control: "r3" },
  { label: "Turn the view", control: "leftStick" },
  { label: "Next camera", control: "north" },
  { label: "Slow motion (hold)", control: "west" },
  { label: "Dyno on / off", control: "south" },
  { label: "Dyno: hold RPM", control: "east" },
  { label: "Previous engine", control: "up" },
  { label: "Next engine", control: "down" },
  { label: "Start the app", control: "start" },
];

export function isActive(control: Control, input: PadInput): boolean {
  switch (control) {
    case "leftStick":
      return Math.hypot(input.leftX, input.leftY) > DEAD_ZONE * 2;
    case "rightStickUp":
      return input.rightY < -STICK_SHIFT;
    case "rightStickDown":
      return input.rightY > STICK_SHIFT;
    case "l2":
    case "r2":
      return input.buttons[Btn[control]] > 0.02;
    default:
      return isDown(input, Btn[control]);
  }
}
