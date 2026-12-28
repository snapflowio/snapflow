// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package pty

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"syscall"

	"github.com/creack/pty"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/shell"
)

const (
	exitSIGINT      = shell.SignalExitBase + int(syscall.SIGINT)
	exitSIGKILL     = shell.SignalExitBase + int(syscall.SIGKILL)
	exitSIGTERM     = shell.SignalExitBase + int(syscall.SIGTERM)
	processFailure  = 1
	cleanExitReason = "clean exit"
)

func exitReason(exitCode int) string {
	switch {
	case exitCode == 0:
		return cleanExitReason
	case exitCode == exitSIGINT:
		return "Ctrl+C"
	case exitCode == exitSIGKILL:
		return "SIGKILL"
	case exitCode == exitSIGTERM:
		return "SIGTERM"
	case exitCode > shell.SignalExitBase:
		return fmt.Sprintf("signal %d", exitCode-shell.SignalExitBase)
	default:
		return "non-zero exit"
	}
}

func (s *Session) Info() SessionInfo {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.info
}

func (s *Session) start() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.info.Active {
		return nil
	}
	if s.cmd != nil {
		return errors.New("PTY session has already been used and cannot be restarted")
	}
	user, err := guestenv.DefaultUser()
	if err != nil {
		return err
	}
	loginShell := shell.Login(user)
	ctx, cancel := context.WithCancel(context.Background())
	cmd := exec.CommandContext(ctx, loginShell, shellInteractive, shellLogin)
	cmd.Dir = s.info.Cwd
	cmd.Env = append(os.Environ(), "SHELL="+loginShell)
	user.Configure(cmd)
	for key, value := range s.info.Envs {
		cmd.Env = append(cmd.Env, key+"="+value)
	}
	ptmx, err := guestenv.StartPTY(cmd, &pty.Winsize{Rows: s.info.Rows, Cols: s.info.Cols})
	if err != nil {
		cancel()
		return fmt.Errorf("start the PTY shell: %w", err)
	}
	s.cmd = cmd
	s.ptmx = ptmx
	s.cancel = cancel
	s.stopped = ctx.Done()
	s.inCh = make(chan []byte, inputQueueCapacity)
	s.info.Active = true
	s.logger.Debug("Started PTY session", "sessionId", s.info.ID, "pid", cmd.Process.Pid)

	output := shell.NewTerminalOutput(ptmx, s.broadcast, s.logger)
	go s.inputWriteLoop(ptmx, s.inCh, s.stopped)
	go s.awaitExit(cmd, ptmx, output)
	return nil
}

func (s *Session) awaitExit(cmd *exec.Cmd, terminal *os.File, output *shell.TerminalOutput) {
	exitCode, err := processExitCode(cmd)
	s.mu.Lock()
	s.info.Active = false
	sessionID := s.info.ID
	s.mu.Unlock()
	s.cancel()
	output.Finish()
	if closeErr := terminal.Close(); closeErr != nil {
		s.logger.Debug("failed to close PTY", "error", closeErr)
	}
	s.finishClients(exitCode)
	s.registry.Release(sessionID, s)
	s.logger.Debug("PTY session process exited and cleaned up", "sessionId", sessionID, "exitCode", exitCode, "exitReason", exitReason(exitCode), "error", err)
}

func processExitCode(cmd *exec.Cmd) (int, error) {
	exitCode, err := shell.ExitCode(cmd.Wait())
	if err != nil {
		return processFailure, err
	}
	return exitCode, nil
}

func (s *Session) kill() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.info.Active {
		return
	}
	shell.SignalProcessTree(context.Background(), s.logger, s.cmd.Process.Pid, syscall.SIGKILL)
	s.cancel()
}

func (s *Session) inputWriteLoop(ptmx *os.File, input <-chan []byte, stopped <-chan struct{}) {
	for {
		select {
		case <-stopped:
			return
		case data := <-input:
			if _, err := ptmx.Write(data); err != nil {
				return
			}
		}
	}
}

func (s *Session) sendToPTY(data []byte) error {
	s.mu.Lock()
	input, stopped := s.inCh, s.stopped
	s.mu.Unlock()
	if input == nil {
		return errors.New("PTY session input channel not available")
	}
	select {
	case input <- data:
		return nil
	case <-stopped:
		return errors.New("PTY session input channel closed")
	}
}

func (s *Session) resize(cols, rows uint16) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.info.Active {
		return errors.New("cannot resize inactive PTY session")
	}
	if err := guestenv.ResizePTY(s.ptmx, rows, cols); err != nil {
		s.logger.Debug("PTY resize error", "error", err)
		return err
	}
	s.info.Cols = cols
	s.info.Rows = rows
	return nil
}
