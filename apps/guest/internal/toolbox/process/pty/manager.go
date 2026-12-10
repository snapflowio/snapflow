// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package pty

import (
	"fmt"

	"github.com/snapflowio/guest/internal/syncmap"
)

func NewPTYManager() *Manager {
	return &Manager{sessions: syncmap.New[string, *Session]()}
}

func (m *Manager) Add(s *Session) bool {
	return m.sessions.SetIfAbsent(s.info.ID, s)
}

func (m *Manager) Get(id string) (*Session, bool) {
	return m.sessions.Get(id)
}

func (m *Manager) Delete(id string) (*Session, bool) {
	return m.sessions.Pop(id)
}

func (m *Manager) Release(id string, s *Session) {
	m.sessions.CompareAndDelete(id, s)
}

func (m *Manager) List() []SessionInfo {
	sessions := m.sessions.Values()
	out := make([]SessionInfo, 0, len(sessions))
	for _, s := range sessions {
		out = append(out, s.Info())
	}
	return out
}

func (m *Manager) VerifyPTYSessionReady(id string) (*Session, error) {
	session, ok := m.Get(id)
	if !ok {
		return nil, fmt.Errorf("PTY session %s not found", id)
	}
	info := session.Info()
	if info.Active {
		return session, nil
	}
	if !info.LazyStart {
		return nil, fmt.Errorf("PTY session '%s' has terminated and is no longer available", id)
	}
	if err := session.start(); err != nil {
		return nil, fmt.Errorf("failed to start PTY session: %w", err)
	}
	return session, nil
}

func (m *Manager) VerifyPTYSessionForResize(id string) (*Session, error) {
	session, ok := m.Get(id)
	if !ok {
		return nil, fmt.Errorf("PTY session %s not found", id)
	}
	info := session.Info()
	if !info.Active && !info.LazyStart {
		return nil, fmt.Errorf("PTY session '%s' has terminated and cannot be resized", id)
	}
	return session, nil
}
