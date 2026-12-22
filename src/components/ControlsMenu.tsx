import { useEffect, useState } from "react";
import { KEY_HELP } from "../hooks/useKeyboard";
import { useAnimationFrame } from "../hooks/useTelemetry";
import { ACTIONS, type Action, isActive } from "../input/actions";
import {
  Btn,
  buttonLabel,
  gamepadsSupported,
  isDown,
  latestInput,
  type PadInfo,
  type PadInput,
  useGamepadInfo,
} from "../input/gamepad";
import { Icon, Segmented, usePopover } from "./ui";

type Tab = "controller" | "keyboard";

/** Controller and keyboard help. The controller tab doubles as a live button test. */
export function ControlsMenu() {
  const { open, setOpen, ref } = usePopover();
  const pad = useGamepadInfo((s) => s.pad);
  const [picked, setPicked] = useState<Tab | null>(null);
  const tab = picked ?? (pad ? "controller" : "keyboard");

  return (
    <div className="anchor controls-menu" data-connected={!!pad} ref={ref}>
      <button
        type="button"
        className="round"
        aria-label="Controls"
        title={pad ? `Controls: ${pad.name}` : "Controls"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name={pad ? "gamepad" : "keyboard"} />
        {pad && <span className="connected-dot" />}
      </button>
      {open && (
        <div className="popover menu controls">
          <Segmented
            size="sm"
            label="Controls"
            value={tab}
            options={[
              ["controller", "Controller"],
              ["keyboard", "Keyboard"],
            ]}
            onChange={setPicked}
          />
          {tab === "controller" ? <ControllerTab pad={pad} /> : <KeyboardTab />}
        </div>
      )}
    </div>
  );
}

function KeyboardTab() {
  return (
    <table className="keys">
      <tbody>
        {KEY_HELP.map(([key, what]) => (
          <tr key={key}>
            <td>
              <kbd>{key}</kbd>
            </td>
            <td>{what}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const IDLE: PadInput = { buttons: [], leftX: 0, leftY: 0, rightX: 0, rightY: 0 };

function ControllerTab({ pad }: { pad: PadInfo | null }) {
  const setTesting = useGamepadInfo((s) => s.setTesting);
  const [input, setInput] = useState<PadInput>(IDLE);
  useAnimationFrame(() => setInput(latestInput() ?? IDLE));

  // Pressing buttons to test them shouldn't rev the engine or change gear.
  useEffect(() => {
    setTesting(true);
    return () => setTesting(false);
  }, [setTesting]);

  if (!gamepadsSupported()) {
    return <p className="hint">This browser doesn't support game controllers.</p>;
  }
  if (!pad) {
    return (
      <div className="pad-empty">
        <Icon name="gamepad" size={32} />
        <b>Press any button to connect</b>
        <p className="hint">
          Plug your controller in, or pair it in your device's Bluetooth settings first.
        </p>
      </div>
    );
  }
  return (
    <>
      <div className="pad-status" role="status">
        <span className="connected-dot" />
        <span className="pad-name">{pad.name}</span>
      </div>
      <PadDiagram input={input} pad={pad} />
      <p className="hint">Try each button. The engine ignores the controller while this is open.</p>
      {!pad.recognised && (
        <p className="hint error">
          Your browser doesn't recognize this controller, so some buttons may be swapped.
        </p>
      )}
      <ul className="pad-actions">
        {ACTIONS.map((action) => (
          <li key={action.label} data-on={isActive(action.control, input)}>
            <span>{action.label}</span>
            <kbd>{controlLabel(action, pad)}</kbd>
          </li>
        ))}
      </ul>
    </>
  );
}

function controlLabel({ control }: Action, pad: PadInfo): string {
  switch (control) {
    case "leftStick":
      return "Left stick";
    case "rightStickUp":
      return "Right stick ↑";
    case "rightStickDown":
      return "Right stick ↓";
    case "up":
      return "D-pad ↑";
    case "down":
      return "D-pad ↓";
    default:
      return buttonLabel(control, pad.family);
  }
}

/** Simple controller drawing whose parts light up as they are used. */
function PadDiagram({ input, pad }: { input: PadInput; pad: PadInfo }) {
  const on = (button: number) => isDown(input, button);
  const label = (button: keyof typeof Btn) => buttonLabel(button, pad.family);
  const face = [
    ["north", 208, 52],
    ["west", 190, 70],
    ["east", 226, 70],
    ["south", 208, 88],
  ] as const;
  const dpad = [
    [Btn.up, 46, 48],
    [Btn.down, 46, 78],
    [Btn.left, 31, 63],
    [Btn.right, 61, 63],
  ] as const;
  const triggers = [
    ["l2", 30],
    ["r2", 186],
  ] as const;
  const shoulders = [
    ["l1", 30],
    ["r1", 186],
  ] as const;
  const sticks = [
    [92, 108, input.leftX, input.leftY, Btn.l3],
    [164, 108, input.rightX, input.rightY, Btn.r3],
  ] as const;

  return (
    <svg className="pad" viewBox="0 0 256 160" role="img" aria-label="Live controller view">
      {triggers.map(([name, x]) => {
        const value = Math.min(1, Math.max(0, input.buttons[Btn[name]] ?? 0));
        return (
          <g key={name}>
            <rect className="part" x={x} y={2} width={40} height={12} rx={4} />
            <rect className="fill" x={x} y={2} width={40 * value} height={12} rx={4} />
            <text x={x + 20} y={11.5}>
              {label(name)}
            </text>
          </g>
        );
      })}
      {shoulders.map(([name, x]) => (
        <g key={name} data-on={on(Btn[name])}>
          <rect className="part" x={x} y={18} width={40} height={10} rx={4} />
          <text x={x + 20} y={26.5}>
            {label(name)}
          </text>
        </g>
      ))}
      <path
        className="body"
        d="M52 34H204C234 34 246 62 250 104C253 138 244 156 230 156C214 156 206 134 192 134H64C50 134 42 156 26 156C12 156 3 138 6 104C10 62 22 34 52 34Z"
      />
      {dpad.map(([button, x, y]) => (
        <g key={button} data-on={on(button)}>
          <rect className="part" x={x} y={y} width={14} height={14} rx={3} />
        </g>
      ))}
      {face.map(([name, cx, cy]) => (
        <g key={name} data-on={on(Btn[name])}>
          <circle className="part" cx={cx} cy={cy} r={9} />
          <text x={cx} y={cy + 3.2}>
            {label(name)}
          </text>
        </g>
      ))}
      {([Btn.select, Btn.start] as const).map((button, i) => (
        <g key={button} data-on={on(button)}>
          <rect className="part" x={102 + i * 34} y={58} width={18} height={8} rx={4} />
        </g>
      ))}
      {sticks.map(([cx, cy, x, y, button]) => (
        <g key={button} data-on={on(button) || Math.hypot(x, y) > 0.2}>
          <circle className="well" cx={cx} cy={cy} r={18} />
          <circle className="part" cx={cx + x * 8} cy={cy + y * 8} r={11} />
        </g>
      ))}
    </svg>
  );
}
