// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sessions

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"syscall"
	"time"

	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/shell"
)

func (s *Service) Delete(ctx context.Context, sessionID string) error {
	found, err := s.lookup(sessionID)
	if err != nil {
		return err
	}
	if !found.deleting.CompareAndSwap(false, true) {
		return nil
	}
	if err := s.terminate(ctx, found); err != nil {
		s.logger.ErrorContext(ctx, "Failed to terminate session", "sessionId", found.id, "error", err)
	}
	found.cancel()
	if err := os.RemoveAll(found.dir); err != nil {
		found.deleting.Store(false)
		return httperror.NewInternal(fmt.Errorf("remove session directory: %w", err))
	}
	s.retained.release(found)
	s.sessions.CompareAndDelete(found.id, found)
	return nil
}

func (s *Service) terminate(ctx context.Context, found *session) error {
	command := found.process()
	if command == nil || command.Process == nil {
		return nil
	}
	pid := command.Process.Pid
	s.signalSession(ctx, found.id, pid, syscall.SIGTERM)
	if s.waitForTermination(ctx, found) {
		s.logger.DebugContext(ctx, "Session terminated gracefully", "sessionId", found.id)
		return nil
	}
	s.logger.DebugContext(ctx, "Session timeout, sending SIGKILL to process group", "sessionId", found.id)
	s.signalSession(ctx, found.id, pid, syscall.SIGKILL)
	err := command.Process.Kill()
	if errors.Is(err, os.ErrProcessDone) {
		return nil
	}
	return err
}

func (s *Service) signalSession(ctx context.Context, sessionID string, pid int, signal syscall.Signal) {
	if err := syscall.Kill(-pid, signal); err != nil && !errors.Is(err, syscall.ESRCH) {
		s.logger.DebugContext(ctx, "Failed to signal session process group", "sessionId", sessionID, "signal", signal, "error", err)
	}
	shell.SignalProcessTree(ctx, s.logger, pid, signal)
}

func (s *Service) reap(found *session, command *exec.Cmd) {
	defer found.cancel()
	exitCode, err := shell.ExitCode(command.Wait())
	if err != nil {
		s.logger.Debug("Failed to reap session process", "sessionId", found.id, "error", err)
		return
	}
	found.recordShellExit(exitCode)
	s.logger.Debug("Session shell exited", "sessionId", found.id, "exitCode", exitCode)
}

func (s *Service) waitForTermination(ctx context.Context, found *session) bool {
	grace := time.NewTimer(s.cfg.TerminationGracePeriod)
	defer grace.Stop()
	select {
	case <-found.ended:
		return true
	case <-grace.C:
		return false
	case <-ctx.Done():
		return false
	}
}
