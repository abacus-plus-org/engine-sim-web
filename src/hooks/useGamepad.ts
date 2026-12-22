import { useEffect, useRef } from "react";
import { DEAD_ZONE, STICK_SHIFT } from "../input/actions";
import { Btn, isDown, type PadInput, pollGamepad, useGamepadInfo } from "../input/gamepad";
import { catalog } from "../mr/catalog";
import { useApp } from "../store";

/** Fired while the left stick is moved; the 3D view turns with it. */
export const ROTATE_EVENT = "gamepad-rotate";
export type RotateDetail = { x: number; y: number };

const SLOW_MOTION = 0.1;
/** Ignores resting noise so a connected controller never fights the on-screen controls. */
const settle = (v: number) => (v < 0.02 ? 0 : v > 0.98 ? 1 : v);

/** Drives the engine with a game controller. Reads it every frame. */
export function useGamepad({ onNextView }: { onNextView: () => void }) {
  const nextView = useRef(onNextView);
  nextView.current = onNextView;

  useEffect(() => {
    let frame = 0;
    let held = new Set<number>();
    let stickY = 0;
    let throttle = 0;
    let clutch = 0;
    let cranking = false;
    let slow = false;
    let driving = false;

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

    const drive = (input: PadInput) => {
      const app = useApp.getState();
      const { controls, setControls } = app;
      const down = new Set(input.buttons.flatMap((_, i) => (isDown(input, i) ? [i] : [])));
      const pressed = (b: number) => down.has(b) && !held.has(b);

      if (pressed(Btn.start)) void app.power();

      // Only write what moved, so the slider and keyboard keep working.
      const r2 = settle(input.buttons[Btn.r2]);
      if (r2 !== throttle) {
        throttle = r2;
        setControls({ throttle });
      }
      const l2 = settle(input.buttons[Btn.l2]);
      if (l2 !== clutch) {
        clutch = l2;
        setControls({ clutch: 1 - clutch });
      }
      if (down.has(Btn.r1) !== cranking) {
        cranking = !cranking;
        setControls({ starter: cranking });
      }
      if (down.has(Btn.west) !== slow) {
        slow = !slow;
        setControls({ simulationSpeed: slow ? SLOW_MOTION : 1 });
      }

      if (pressed(Btn.l1)) setControls({ ignition: !controls.ignition });
      if (pressed(Btn.r3)) setControls({ gear: -1 });
      if (pressed(Btn.south)) setControls({ dyno: { enabled: !controls.dyno.enabled } });
      if (pressed(Btn.east)) setControls({ dyno: { hold: !controls.dyno.hold } });
      if (pressed(Btn.north)) nextView.current();
      if (pressed(Btn.up)) changeEngine(-1);
      if (pressed(Btn.down) || pressed(Btn.touchpad)) changeEngine(1);

      const y = input.rightY;
      if (y < -STICK_SHIFT && stickY >= -STICK_SHIFT) shift(1);
      else if (y > STICK_SHIFT && stickY <= STICK_SHIFT) shift(-1);
      stickY = y;

      const { leftX: x, leftY } = input;
      if (Math.abs(x) > DEAD_ZONE || Math.abs(leftY) > DEAD_ZONE) {
        const detail: RotateDetail = { x, y: leftY };
        window.dispatchEvent(new CustomEvent(ROTATE_EVENT, { detail }));
      }
      held = down;
    };

    /** Unplugging or testing must not leave the starter cranking or the throttle open. */
    const release = () => {
      const { setControls } = useApp.getState();
      if (cranking) setControls({ starter: false });
      if (throttle > 0) setControls({ throttle: 0 });
      if (clutch > 0) setControls({ clutch: 1 });
      if (slow) setControls({ simulationSpeed: 1 });
      stickY = 0;
      throttle = 0;
      clutch = 0;
      cranking = false;
      slow = false;
    };

    const loop = () => {
      const input = pollGamepad();
      if (input && !useGamepadInfo.getState().testing) {
        if (!driving) {
          // Buttons already down when driving (re)starts shouldn't trigger anything.
          held = new Set(input.buttons.flatMap((_, i) => (isDown(input, i) ? [i] : [])));
          held.delete(Btn.start);
          stickY = input.rightY;
        }
        driving = true;
        drive(input);
      } else {
        if (driving) release();
        driving = false;
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      release();
    };
  }, []);
}
