// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package shell

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"syscall"

	"github.com/snapflowio/guest/internal/guestenv"
)

type TTYSize struct {
	Height uint16
	Width  uint16
}

const commandFlag = "-c"

type SpawnTTYOptions struct {
	Command string
	Dir     string
	StdIn   io.Reader
	StdOut  io.Writer
	Term    string
	Env     []string
	SizeCh  <-chan TTYSize
	User    guestenv.User
}

func CommandArguments(command string) []string {
	if command == "" {
		return nil
	}
	return []string{commandFlag, command}
}

func SpawnTTY(ctx context.Context, opts SpawnTTYOptions) (int, error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()

	environment, err := opts.User.Container.Environment()
	if err != nil {
		return FailedExitCode, err
	}
	loginShell := Login(opts.User)
	cmd := exec.CommandContext(ctx, loginShell, CommandArguments(opts.Command)...)
	cmd.Cancel = func() error { return cmd.Process.Signal(syscall.SIGHUP) }
	cmd.WaitDelay = PipeDrainTimeout
	cmd.Dir = opts.Dir
	cmd.Env = append(environment, "TERM="+opts.Term, "SHELL="+loginShell)
	opts.User.Configure(cmd)
	cmd.Env = append(cmd.Env, opts.Env...)

	terminal, err := opts.User.Container.StartPTY(cmd, nil)
	if err != nil {
		return FailedExitCode, err
	}
	go resizeTTY(ctx, terminal, opts.SizeCh)
	go func() {
		if bytesCopied, copyErr := io.Copy(terminal, opts.StdIn); copyErr != nil {
			slog.Debug("Terminal input stream closed", "bytesCopied", bytesCopied, "error", copyErr)
		}
	}()

	output := NewTerminalOutput(terminal, func(data []byte) {
		if ctx.Err() != nil {
			return
		}
		if bytesWritten, writeErr := opts.StdOut.Write(data); writeErr != nil {
			slog.Debug("Terminal client stopped reading", "bytesWritten", bytesWritten, "error", writeErr)
			cancel()
		}
	}, slog.Default())
	exitCode, reapErr := ExitCode(cmd.Wait())
	output.Finish()
	cancel()
	var closeErr error
	if err := terminal.Close(); err != nil {
		closeErr = fmt.Errorf("close terminal: %w", err)
	}
	return exitCode, errors.Join(closeErr, reapErr)
}

func resizeTTY(ctx context.Context, terminal *os.File, sizes <-chan TTYSize) {
	for {
		select {
		case <-ctx.Done():
			return
		case size, open := <-sizes:
			if !open {
				return
			}
			if err := guestenv.ResizePTY(terminal, size.Height, size.Width); err != nil {
				slog.Debug("Unable to resize terminal", "error", err)
			}
		}
	}
}
