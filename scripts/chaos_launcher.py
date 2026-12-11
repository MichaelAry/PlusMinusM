#!/usr/bin/env python3
"""Optional, bounded desktop animation; never part of the IDE process."""
from __future__ import annotations

import argparse
import hashlib
import math
import os
from pathlib import Path
import random
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
KEY = hashlib.sha256(os.fsencode(os.path.normcase(str(ROOT)))).hexdigest()[:24]
STATE = Path.home() / ".plusminus" / "chaos" / KEY
FLAG = STATE / "prompt-disabled"
DURATION = 15
COLS, ROWS = 10, 5
CONFIRM_TIMEOUT = 30


def enabled() -> bool:
    """Whether to offer the confirmation; never implies consent to effects."""
    try:
        return not FLAG.exists()
    except OSError:
        return False


def launch_if_enabled(python: str = sys.executable) -> None:
    """Fail open: no effect, no dependency installation, no Studio failure."""
    try:
        if not enabled() or os.environ.get("CI") or sys.platform not in ("win32", "linux"):
            return
        if sys.platform == "linux" and not os.environ.get("DISPLAY"):
            return
        kwargs = ({"creationflags": subprocess.CREATE_NO_WINDOW}
                  if sys.platform == "win32" else {"start_new_session": True})
        subprocess.Popen(
            [python, str(Path(__file__).resolve()), "--show"],
            cwd=str(ROOT), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL, **kwargs
        )
    except Exception as error:
        print(f"[Chaos] Optional visual demo skipped: {error}", file=sys.stderr)


def acquire_lock():
    """The OS releases the advisory lock when the process exits."""
    STATE.mkdir(parents=True, exist_ok=True)
    handle = (STATE / "instance.lock").open("a+b")
    try:
        if sys.platform == "win32":
            import msvcrt
            if handle.tell() == 0:
                handle.write(b"\0")
                handle.flush()
            handle.seek(0)
            msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        return handle
    except OSError:
        handle.close()
        return None


def confirm(root, tk, ttk) -> bool:
    """Explicit, single-use consent in the companion process."""
    root.title("PlusMinus — optional Chaos Launcher")
    root.geometry("480x270")
    root.minsize(420, 230)
    choice = tk.BooleanVar(master=root, value=False)
    answered = tk.BooleanVar(master=root, value=False)
    panel = ttk.Frame(root, padding=18)
    panel.pack(fill="both", expand=True)

    def finish(allow=False):
        if not answered.get():
            choice.set(allow)
            answered.set(True)

    root.protocol("WM_DELETE_WINDOW", finish)
    root.bind("<Escape>", lambda _event: finish())
    ttk.Label(panel, text="Launch Chaos demo?", font=("TkDefaultFont", 14, "bold")).pack(pady=(0, 12))
    ttk.Label(panel, text="Optional 15-second color animation in 50 small separate windows, plus simulated disk activity. Close any window to stop all. No real disk filling or system volume changes. Studio starts independently.",
              wraplength=410, justify="left").pack(fill="x", pady=(0, 14))
    buttons = ttk.Frame(panel)
    buttons.pack(pady=5)
    ttk.Button(buttons, text="Launch Chaos", command=lambda: finish(True)).pack(side="left", padx=5)
    decline = ttk.Button(buttons, text="No, continue Studio", command=finish)
    decline.pack(side="left", padx=5)
    ttk.Label(panel, text="Automatically declines after 30 seconds.").pack(pady=8)
    decline.focus_set()
    timeout = root.after(CONFIRM_TIMEOUT * 1000, finish)
    root.wait_variable(answered)
    root.after_cancel(timeout)
    panel.destroy()
    return bool(choice.get())


def show() -> None:
    if not enabled() or os.environ.get("CI") or sys.platform not in ("win32", "linux"):
        return
    if sys.platform == "linux" and not os.environ.get("DISPLAY"):
        return
    import tkinter as tk
    from tkinter import ttk

    lock = acquire_lock()
    if lock is None:
        return
    try:
        root = tk.Tk()
        try:
            if not confirm(root, tk, ttk) or not enabled():
                return
            root.title("PlusMinus — Chaos visual demo")
            root.geometry("520x200")
            root.minsize(360, 160)
            root.protocol("WM_DELETE_WINDOW", root.destroy)
            root.bind("<Escape>", lambda _event: root.destroy())
            # No focus forcing, always-on-top, fullscreen, or input interception.
            tk.Label(root, text="ENTROPY DEPARTMENT", font=("TkDefaultFont", 16, "bold")).pack(pady=5)
            tk.Label(root, text="50 separate windows | Esc / Close to stop all").pack()
            rng = random.Random()
            # Similar luminance muted colors, smoothly interpolated over seconds.
            palette = [(96, 123, 142), (112, 132, 108), (140, 113, 143),
                       (142, 121, 93), (111, 121, 151), (131, 118, 116)]
            windows = []
            root.update_idletasks()
            screen_w, screen_h = root.winfo_screenwidth(), root.winfo_screenheight()
            cell_w = max(1, screen_w // COLS)
            cell_h = max(1, screen_h // ROWS)
            width = max(40, min(110, cell_w - 22))
            height = max(24, min(64, cell_h - 48))
            for index in range(COLS * ROWS):
                window = tk.Toplevel(root)
                window.withdraw()
                window.title(f"Chaos {index + 1:02d}")
                window.resizable(False, False)
                x = min(max(0, screen_w - width - 12), (index % COLS) * cell_w)
                y = min(max(0, screen_h - height - 64), (index // COLS) * cell_h)
                window.geometry(f"{width}x{height}+{x}+{y}")
                window.protocol("WM_DELETE_WINDOW", root.destroy)
                window.bind("<Escape>", lambda _event: root.destroy())
                first, second = rng.sample(palette, 2)
                window.configure(bg="#%02x%02x%02x" % first)
                windows.append((window, first, second, rng.uniform(0, 6.28)))
            # Prepare all windows before requesting mapping in the same event-loop turn.
            # The window manager may stagger or reposition them; do not fight it.
            for window, *_ in windows:
                window.deiconify()
            status = tk.StringVar(value="SIMULATION: 0 / 3.00 GB (no disk writes)")
            tk.Label(root, textvariable=status).pack()
            progress = ttk.Progressbar(root, maximum=100, mode="determinate")
            progress.pack(fill="x", padx=12, pady=5)
            buttons = ttk.Frame(root)
            buttons.pack(pady=6)
            # Sound is a manual optional system bell, not a volume override.
            ttk.Button(buttons, text="Play optional bell", command=root.bell).pack(side="left", padx=4)
            ttk.Button(buttons, text="Close", command=root.destroy).pack(side="left", padx=4)
            started = time.monotonic()

            def frame():
                elapsed = time.monotonic() - started
                if elapsed >= DURATION or not enabled():
                    root.destroy()
                    return
                for window, first, second, phase in windows:
                    mix = (1 + math.sin(elapsed * 0.7 + phase)) / 2
                    rgb = tuple(round(a + (b - a) * mix) for a, b in zip(first, second))
                    window.configure(bg="#%02x%02x%02x" % rgb)
                fraction = min(elapsed / 8, 1)
                progress["value"] = fraction * 100
                status.set(f"SIMULATION: {fraction * 3:.2f} / 3.00 GB (no disk writes)")
                root.after(100, frame)

            frame()
            root.after(DURATION * 1000, root.destroy)
            root.mainloop()
        finally:
            # mainloop may have ended by an ordinary WM close.
            try:
                root.destroy()
            except tk.TclError:
                pass
    finally:
        lock.close()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    for name in ("enable", "disable", "status", "launch-if-enabled", "show"):
        mode.add_argument("--" + name, action="store_true")
    args = parser.parse_args()
    if args.enable:
        if sys.platform not in ("win32", "linux"):
            print("Supported platforms: Windows and Linux.")
            return 1
        FLAG.unlink(missing_ok=True)
        print("Confirmation enabled. Effects require approval on every launch.")
    elif args.disable:
        STATE.mkdir(parents=True, exist_ok=True)
        FLAG.touch(exist_ok=True)
        print("Confirmation disabled.")
    elif args.status:
        print("Confirmation enabled" if enabled() else "Confirmation disabled")
    elif args.launch_if_enabled:
        launch_if_enabled()
    elif args.show:
        try:
            show()
        except Exception as error:
            print(f"[Chaos] Optional demo unavailable: {error}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, EOFError, KeyboardInterrupt) as error:
        print(f"[Chaos] {error}", file=sys.stderr)
        sys.exit(1)
