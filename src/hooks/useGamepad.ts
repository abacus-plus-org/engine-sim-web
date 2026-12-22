import { useEffect } from "react";
import { catalog } from "../mr/catalog";
import { useApp } from "../store";

/** Fired while the left stick is moved; the 3D view turns with it. */
export const ROTATE_EVENT = "gamepad-rotate";
export type RotateDetail = { x: number; y: number };

/** Standard button order (PlayStation / Xbox). */
const BUTTON = {
  l1: 4,
  r1: 5,
  r2: 7,
  options: 9,
  r3: 11,
  up: 12,
  down: 13,
  touchpad: 17,
} as const;

const SHIFT_AT = 0.6;
const DEAD_ZONE = 0.1;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Game controller support. Reads the first connected controller every frame. */
export function useGamepad() {
  useEffect(() => {
    let frame = 0;
    let held = new Set<number>();
    let stickY = 0;
    let padThrottle = 0;
    let cranking = false;
    /** Non-standard pads report triggers as axes resting at -1, but read 0 until first moved. */
    const triggerAxes = new Set<number>();

    const readThrottle = (pad: Gamepad) => {
      let value = pad.buttons[BUTTON.r2]?.value ?? 0;
      if (pad.mapping !== "standard") {
        for (const axis of [4, 5]) {
          const v = pad.axes[axis];
          if (v === undefined) continue;
          if (v < -0.9) triggerAxes.add(axis);
          if (triggerAxes.has(axis)) value = Math.max(value, (v + 1) / 2);
        }
      }
      return value < 0.02 ? 0 : clamp01(value);
    };

    const shift = (by: number) => {
      const { controls, info, setControls } = useApp.getState();
      const top = (info?.gears ?? 1) - 1;
      setControls({ gear: Math.min(top, Math.max(-1, controls.gear + by)) });
    };

    const changeEngine = (by: number) => {
      const { sourceId, selectSource } = useApp.getState();
      const at = catalog.findIndex((e) => e.id === sourceId);
      const from = at < 0 && by < 0 ? 0 : at;
      void selectSource(catalog[(from + by + catalog.length) % catalog.length].id);
    };

    const read = (pad: Gamepad) => {
      const app = useApp.getState();
      const down = new Set<number>();
      pad.buttons.forEach((b, i) => {
        if (b.pressed) down.add(i);
      });
      const pressed = (b: number) => down.has(b) && !held.has(b);

      // Only write when the trigger moves, so the slider and keyboard keep working.
      const throttle = readThrottle(pad);
      if (Math.abs(throttle - padThrottle) > 0.004 || (throttle === 0 && padThrottle !== 0)) {
        padThrottle = throttle;
        app.setControls({ throttle });
      }

      if (pressed(BUTTON.l1)) app.setControls({ ignition: !app.controls.ignition });
      if (down.has(BUTTON.r1) !== cranking) {
        cranking = !cranking;
        app.setControls({ starter: cranking });
      }
      if (pressed(BUTTON.options)) void app.power();
      if (pressed(BUTTON.r3)) app.setControls({ clutch: 1, gear: -1 });

      const y = pad.axes[3] ?? 0;
      if (y < -SHIFT_AT && stickY >= -SHIFT_AT) shift(1);
      else if (y > SHIFT_AT && stickY <= SHIFT_AT) shift(-1);
      stickY = y;

      if (pressed(BUTTON.up)) changeEngine(-1);
      if (pressed(BUTTON.down) || pressed(BUTTON.touchpad)) changeEngine(1);
      held = down;

      const [lx = 0, ly = 0] = pad.axes;
      if (Math.abs(lx) > DEAD_ZONE || Math.abs(ly) > DEAD_ZONE) {
        const detail: RotateDetail = { x: lx, y: ly };
        window.dispatchEvent(new CustomEvent(ROTATE_EVENT, { detail }));
      }
    };

    /** Unplugging must not leave the starter cranking or the throttle open. */
    const release = () => {
      const { setControls } = useApp.getState();
      if (cranking) setControls({ starter: false });
      if (padThrottle > 0) setControls({ throttle: 0 });
      held = new Set();
      stickY = 0;
      padThrottle = 0;
      cranking = false;
      triggerAxes.clear();
    };

    let connected = false;
    const loop = () => {
      const pad = navigator.getGamepads?.().find((p) => p?.connected);
      if (pad) read(pad);
      else if (connected) release();
      connected = !!pad;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      release();
    };
  }, []);
}
