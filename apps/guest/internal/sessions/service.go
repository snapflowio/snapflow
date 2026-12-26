// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sessions

import (
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/syncmap"
)

const (
	sessionsDirectory = "sessions"
	maximumIDLength   = 128
	EntrypointID      = "entrypoint"
	EntrypointCommand = "entrypoint_command"
	idPunctuation     = "._-"
)

type Config struct {
	ConfigDir              string
	TerminationGracePeriod time.Duration
}

type Dependencies struct {
	Logger *slog.Logger
}

type Service struct {
	cfg      Config
	logger   *slog.Logger
	root     string
	sessions *syncmap.Map[string, *session]
	retained retention
	sweep    containerSweep
}

type containerSweep struct {
	mu   sync.Mutex
	done bool
}

func New(cfg Config, deps Dependencies) *Service {
	return &Service{
		cfg:      cfg,
		logger:   deps.Logger.With(slog.String("component", "session_service")),
		root:     filepath.Join(cfg.ConfigDir, sessionsDirectory),
		sessions: syncmap.New[string, *session](),
	}
}

func ValidateID(id string) error {
	if len(id) > maximumIDLength || strings.IndexFunc(id, invalidIDCharacter) >= 0 || strings.Trim(id, ".") == "" {
		return httperror.NewBadRequest(fmt.Errorf("identifier %q must be 1 to %d letters, digits, dots, underscores or hyphens and not only dots", id, maximumIDLength))
	}
	return nil
}

func invalidIDCharacter(character rune) bool {
	switch {
	case character >= 'a' && character <= 'z', character >= 'A' && character <= 'Z', character >= '0' && character <= '9':
		return false
	default:
		return !strings.ContainsRune(idPunctuation, character)
	}
}

func (s *Service) lookup(sessionID string) (*session, error) {
	if err := ValidateID(sessionID); err != nil {
		return nil, err
	}
	if sessionID == EntrypointID {
		return entrypointSession(), nil
	}
	found, ok := s.sessions.Get(sessionID)
	if !ok {
		return nil, httperror.NewNotFound(errors.New("session not found"))
	}
	return found, nil
}

func (s *Service) lookupCommand(sessionID, commandID string) (*session, *command, error) {
	found, err := s.lookup(sessionID)
	if err != nil {
		return nil, nil, err
	}
	if err := ValidateID(commandID); err != nil {
		return nil, nil, err
	}
	target, ok := found.commands.Get(commandID)
	if !ok {
		return nil, nil, httperror.NewNotFound(errors.New("command not found"))
	}
	return found, target, nil
}

func removeDirectory(dir string) error {
	return errors.Join(os.RemoveAll(dir), guestenv.Enter(func() error { return os.RemoveAll(dir) }))
}
