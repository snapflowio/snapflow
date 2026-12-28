// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package session

import "github.com/snapflowio/guest/internal/sessions"

type CreateSessionRequest struct {
	SessionID string `json:"sessionId" validate:"required"`
} //	@name	CreateSessionRequest

type ExecuteRequest struct {
	Command           string `json:"command" validate:"required"`
	RunAsync          bool   `json:"runAsync"`
	SuppressInputEcho bool   `json:"suppressInputEcho"`
} //	@name	SessionExecuteRequest

type SendInputRequest struct {
	Data string `json:"data" validate:"required"`
} //	@name	SessionSendInputRequest

type ExecuteResponse struct {
	CommandID string          `json:"cmdId" validate:"required"`
	Output    *string         `json:"output"`
	Stdout    *string         `json:"stdout"`
	Stderr    *string         `json:"stderr"`
	ExitCode  *int            `json:"exitCode"`
	Truncated bool            `json:"truncated"`
	Failure   *ExecuteFailure `json:"failure,omitempty"`
} //	@name	SessionExecuteResponse

type ExecuteFailure struct {
	StatusCode int    `json:"statusCode" validate:"required"`
	Code       string `json:"code" validate:"required"`
	Message    string `json:"message" validate:"required"`
} //	@name	SessionExecuteFailure

type CommandLogsResponse struct {
	Output string `json:"output" validate:"required"`
	Stdout string `json:"stdout" validate:"required"`
	Stderr string `json:"stderr" validate:"required"`
} //	@name	SessionCommandLogsResponse

type CommandDTO struct {
	ID       string `json:"id" validate:"required"`
	Command  string `json:"command" validate:"required"`
	ExitCode *int   `json:"exitCode,omitempty"`
} //	@name	Command

type DTO struct {
	SessionID string        `json:"sessionId" validate:"required"`
	Commands  []*CommandDTO `json:"commands" validate:"required"`
} //	@name	Session

func CommandToDTO(c *sessions.Command) *CommandDTO {
	return &CommandDTO{
		ID:       c.ID,
		Command:  c.Command,
		ExitCode: c.ExitCode,
	}
}

func ToDTO(s *sessions.Session) *DTO {
	commands := make([]*CommandDTO, 0, len(s.Commands))
	for index := range s.Commands {
		commands = append(commands, CommandToDTO(&s.Commands[index]))
	}

	return &DTO{
		SessionID: s.ID,
		Commands:  commands,
	}
}
