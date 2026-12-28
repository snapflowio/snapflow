# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

import io
import json
import os
import signal
import sys
import traceback
from contextlib import redirect_stderr, redirect_stdout

COMMANDS_FD = 4
MESSAGES_FD = 5
STREAM_FLUSH_CHARS = 1024
MAX_CHUNK_CHARS = 1 << 16
MAX_ERROR_CHARS = 1 << 14
CUT_NOTICE = "\n[... cut ...]\n"


class REPLWorker:
    def __init__(self):
        os.set_inheritable(COMMANDS_FD, False)
        os.set_inheritable(MESSAGES_FD, False)
        self.commands = open(COMMANDS_FD, "r", encoding="utf-8")  # pylint: disable=consider-using-with
        self.messages = open(MESSAGES_FD, "w", encoding="utf-8")  # pylint: disable=consider-using-with
        self.globals = {
            "__name__": "__main__",
            "__doc__": None,
            "__package__": None,
            "__builtins__": __builtins__,
        }
        self.should_shutdown = False
        self.signal_interrupted = False
        self._setup_signals()

    def _emit(self, chunk: dict):
        try:
            self.messages.write(json.dumps(chunk) + "\n")
            self.messages.flush()
        except Exception as e:
            sys.__stderr__.write(f"Failed to send chunk: {e}\n")

    class _StreamEmitter(io.TextIOBase):
        def __init__(self, worker: "REPLWorker", stream_type: str):
            self.worker = worker
            self.stream_type = stream_type
            self._buffer: list[str] = []

        def writable(self):
            return True

        def write(self, data):  # type: ignore[override]
            if not data:
                return 0
            if not isinstance(data, str):
                data = str(data)
            self._buffer.append(data)
            if "\n" in data or sum(len(chunk) for chunk in self._buffer) >= STREAM_FLUSH_CHARS:
                self.flush()
            return len(data)

        def flush(self):  # type: ignore[override]
            if not self._buffer:
                return
            payload = "".join(self._buffer)
            self._buffer.clear()
            for start in range(0, len(payload), MAX_CHUNK_CHARS):
                # pylint: disable=protected-access
                self.worker._emit({"type": self.stream_type, "text": payload[start : start + MAX_CHUNK_CHARS]})

        def isatty(self):
            return False

        @property
        def encoding(self):
            return "utf-8"

        def close(self):  # type: ignore[override]
            self.flush()
            return super().close()

    def _setup_signals(self):
        def sigint_handler(_signum, _frame):
            self.signal_interrupted = True
            raise KeyboardInterrupt("Execution interrupted")

        def sigterm_handler(_signum, _frame):
            self.should_shutdown = True
            self.signal_interrupted = True
            raise KeyboardInterrupt("Shutting down")

        signal.signal(signal.SIGINT, sigint_handler)
        signal.signal(signal.SIGTERM, sigterm_handler)

    def _clean_tb(self, etype, evalue, tb):
        frames = [f for f in traceback.extract_tb(tb) if f.filename == "<string>"]
        if not frames:
            return f"{etype.__name__}: {evalue}\n"
        parts = ["Traceback (most recent call last):\n"]
        for f in frames:
            parts.append(f'  File "<stdin>", line {f.lineno}\n')
            if f.line:
                parts.append(f"    {f.line}\n")
        parts.append(f"{etype.__name__}: {evalue}\n")
        return "".join(parts)

    def _cut(self, text: str) -> str:
        if len(text) <= MAX_ERROR_CHARS:
            return text
        half = MAX_ERROR_CHARS // 2
        return text[:half] + CUT_NOTICE + text[-half:]

    def _error_chunk(self, error: BaseException) -> dict:
        return {
            "type": "error",
            "name": self._cut(type(error).__name__),
            "value": self._cut(str(error)),
            "traceback": self._cut(self._clean_tb(type(error), error, error.__traceback__)),
        }

    def execute_code(self, code: str, envs=None) -> None:
        stdout_emitter = self._StreamEmitter(self, "stdout")
        stderr_emitter = self._StreamEmitter(self, "stderr")
        control_text, error_chunk = "completed", None
        env_snapshot = None

        self.signal_interrupted = False
        try:
            if envs:
                env_snapshot = {}
                for key, value in envs.items():
                    if not isinstance(key, str):
                        key = str(key)
                    previous = os.environ.get(key)
                    env_snapshot[key] = previous

                    if value is None:
                        os.environ.pop(key, None)
                    else:
                        os.environ[key] = str(value)

            with redirect_stdout(stdout_emitter), redirect_stderr(stderr_emitter):
                compiled = compile(code, "<string>", "exec")
                exec(compiled, self.globals)  # pylint: disable=exec-used

        except KeyboardInterrupt as e:
            if self.signal_interrupted:
                control_text = "interrupted"
            else:
                error_chunk = self._error_chunk(e)

        except SystemExit:
            pass

        except Exception as e:
            error_chunk = self._error_chunk(e)
        finally:
            stdout_emitter.flush()
            stderr_emitter.flush()
            if env_snapshot is not None:
                for key, previous in env_snapshot.items():
                    if previous is None:
                        os.environ.pop(key, None)
                    else:
                        os.environ[key] = previous
            if error_chunk:
                self._emit(error_chunk)
            self._emit({"type": "control", "text": control_text})

    def handle_command(self, line: str) -> None:
        try:
            msg = json.loads(line)
            envs = msg.get("envs")
            if envs is not None and not isinstance(envs, dict):
                raise ValueError("envs must be an object")
            self.execute_code(msg.get("code", ""), envs)
        except Exception as e:
            self._emit(self._error_chunk(e))

    def run(self):
        while True:
            if self.should_shutdown:
                break

            try:
                line = self.commands.readline()
                if not line:
                    break
                line = line.strip()
                if not line:
                    continue
                self.handle_command(line)
            except KeyboardInterrupt:
                continue
            except Exception as e:
                sys.__stderr__.write(f"Fatal error in main loop: {e}\n")
                break


if __name__ == "__main__":
    REPLWorker().run()
