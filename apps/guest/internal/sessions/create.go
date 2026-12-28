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
	"path/filepath"
	"syscall"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/shell"
	"github.com/snapflowio/guest/internal/syncmap"
)

const (
	rootDirectoryMode    = 0o755
	sessionDirectoryMode = 0o700
)

func (s *Service) Prepare() error {
	if err := os.RemoveAll(s.root); err != nil {
		return fmt.Errorf("clear sessions from the previous boot: %w", err)
	}
	if err := os.MkdirAll(s.root, rootDirectoryMode); err != nil {
		return fmt.Errorf("create sessions directory: %w", err)
	}
	return nil
}

func (s *Service) clearContainerSessions() error {
	s.sweep.mu.Lock()
	defer s.sweep.mu.Unlock()
	if s.sweep.done {
		return nil
	}
	if err := guestenv.Enter(func() error { return os.RemoveAll(s.root) }); err != nil {
		return fmt.Errorf("clear container sessions from the previous boot: %w", err)
	}
	s.sweep.done = true
	return nil
}

func (s *Service) Create(ctx context.Context, sessionID string) error {
	if err := ValidateID(sessionID); err != nil {
		return err
	}
	if err := s.clearContainerSessions(); err != nil {
		return err
	}
	dir := filepath.Join(s.root, uuid.NewString())
	sessionContext, cancel := context.WithCancel(context.WithoutCancel(ctx))
	reserved := &session{id: sessionID, dir: dir, commands: syncmap.New[string, *command](), ended: sessionContext.Done(), cancel: cancel}
	if !s.sessions.SetIfAbsent(sessionID, reserved) {
		cancel()
		return httperror.NewConflict(errors.New("session already exists"))
	}
	if err := s.start(sessionContext, reserved); err != nil {
		s.sessions.Pop(sessionID)
		cancel()
		return err
	}
	return nil
}

func (s *Service) start(ctx context.Context, reserved *session) error {
	user, err := guestenv.DefaultUser()
	if err != nil {
		return httperror.NewInternal(err)
	}
	reserved.user = user
	if err := os.MkdirAll(s.root, rootDirectoryMode); err != nil {
		return fmt.Errorf("create sessions directory: %w", err)
	}
	if err := os.MkdirAll(reserved.dir, sessionDirectoryMode); err != nil {
		return fmt.Errorf("create session log directory: %w", err)
	}
	if err := guestenv.Enter(func() error { return user.MkdirAll(reserved.dir, sessionDirectoryMode) }); err != nil {
		return fmt.Errorf("create session directory: %w", err)
	}
	cmd := exec.CommandContext(ctx, shell.Interactive(user.Container))
	cmd.Dir = guestenv.WorkDir(user)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	user.Configure(cmd)
	stdinWriter, err := cmd.StdinPipe()
	if err != nil {
		return fmt.Errorf("open session shell input: %w", err)
	}
	if err := guestenv.Start(cmd); err != nil {
		return fmt.Errorf("start session shell: %w", err)
	}
	reserved.attach(cmd, stdinWriter)
	go s.reap(reserved, cmd)
	return nil
}
