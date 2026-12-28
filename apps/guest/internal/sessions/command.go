// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sessions

func (s *Service) GetCommand(sessionID, commandID string) (*Command, error) {
	_, found, err := s.lookupCommand(sessionID, commandID)
	if err != nil {
		return nil, err
	}
	described := found.describe()
	return &described, nil
}

func (s *Service) Get(sessionID string) (*Session, error) {
	found, err := s.lookup(sessionID)
	if err != nil {
		return nil, err
	}
	described := found.describe()
	return &described, nil
}

func (s *Service) List() []Session {
	sessions := []Session{}
	for _, found := range s.sessions.Values() {
		sessions = append(sessions, found.describe())
	}
	return sessions
}

func (s *session) describe() Session {
	described := Session{ID: s.id, Commands: []Command{}}
	for _, item := range s.commands.Values() {
		described.Commands = append(described.Commands, item.describe())
	}
	return described
}

func (c *command) describe() Command {
	return Command{ID: c.id, Command: c.text, ExitCode: c.recordedExitCode()}
}
