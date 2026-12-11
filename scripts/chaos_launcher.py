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
FLAG = STATE / "enabled"
DURATION = 15
COLS, ROWS = 10, 5
TOKEN = b"visual-demo-v1\n"


def enabled() -> bool:
    try:
        return FLAG.is_file() and FLAG.read_bytes() == TOKEN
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
            root.title("PlusMinus — Chaos visual demo")
            root.geometry("680x420")
            root.minsize(360, 280)
            root.protocol("WM_DELETE_WINDOW", root.destroy)
            root.bind("<Escape>", lambda _event: root.destroy())
            # No focus forcing, always-on-top, fullscreen, or input interception.
            tk.Label(root, text="ENTROPY DEPARTMENT", font=("TkDefaultFont", 16, "bold")).pack(pady=5)
            tk.Label(root, text="50 animated tiles | Esc / Close to stop").pack()
            canvas = tk.Canvas(root, bg="#34363d", highlightthickness=0)
            canvas.pack(fill="both", expand=True, padx=10, pady=8)
            rng = random.Random()
            # Similar luminance muted colors, smoothly interpolated over seconds.
            palette = [(96, 123, 142), (112, 132, 108), (140, 113, 143),
                       (142, 121, 93), (111, 121, 151), (131, 118, 116)]
            tiles = []
            for _ in range(COLS * ROWS):
                tiles.append((canvas.create_rectangle(0, 0, 0, 0, width=0),
                              rng.choice(palette), rng.choice(palette), rng.uniform(0, 6.28)))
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
                width = max(canvas.winfo_width(), 1) / COLS
                height = max(canvas.winfo_height(), 1) / ROWS
                for index, (item, first, second, phase) in enumerate(tiles):
                    mix = (1 + math.sin(elapsed * 0.7 + phase)) / 2
                    rgb = tuple(round(a + (b - a) * mix) for a, b in zip(first, second))
                    x, y = index % COLS, index // COLS
                    canvas.coords(item, x * width + 2, y * height + 2,
                                  (x + 1) * width - 2, (y + 1) * height - 2)
                    canvas.itemconfigure(item, fill="#%02x%02x%02x" % rgb)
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
        if not sys.stdin.isatty():
            print("Enable from an interactive terminal on this computer.")
            return 1
        print("Enable a 15-second animation window at each source Studio launch.")
        print("No storage test, system volume changes, or flashing.")
        if input("Type ENABLE CHAOS to agree: ") != "ENABLE CHAOS":
            print("Not enabled.")
            return 1
        STATE.mkdir(parents=True, exist_ok=True)
        if not enabled():
            with FLAG.open("xb") as handle:
                handle.write(TOKEN)
        print("Enabled for this checkout and OS account. Disable with --disable.")
    elif args.disable:
        FLAG.unlink(missing_ok=True)
        print("Disabled.")
    elif args.status:
        print("Enabled" if enabled() else "Disabled")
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
