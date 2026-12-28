// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package interpreter

import (
	"log/slog"
	"sync"
	"time"

	"github.com/snapflowio/guest/internal/httpx"
)

const (
	writeWait          = 10 * time.Second
	maxExecuteRequest  = 16 << 20
	gracePeriod        = 2 * time.Second
	defaultTimeout     = 10 * time.Minute
	jobQueueCapacity   = 128
	clientSendCapacity = 1024
	defaultContextID   = "default"
)

const (
	WebSocketCloseTimeout httpx.CloseCode = 4008
)

const (
	ChunkTypeStdout  = "stdout"
	ChunkTypeStderr  = "stderr"
	ChunkTypeError   = "error"
	ChunkTypeControl = "control"
)

const (
	ControlChunkTypeCompleted   = "completed"
	ControlChunkTypeInterrupted = "interrupted"
)

const (
	LanguagePython = "python"
)

type Controller struct {
	logger   *slog.Logger
	contexts *Manager
}

type CreateContextRequest struct {
	Cwd      *string `json:"cwd"`
	Language *string `json:"language"`
} //	@name	CreateContextRequest

type ExecuteRequest struct {
	Code      string             `json:"code" binding:"required"`
	ContextID *string            `json:"contextId"`
	Timeout   *int64             `json:"timeout"`
	Envs      *map[string]string `json:"envs"`
} //	@name	ExecuteRequest

type ListContextsResponse struct {
	Contexts []ContextInfo `json:"contexts" binding:"required"`
} //	@name	ListContextsResponse

type ContextInfo struct {
	ID        string    `json:"id" binding:"required"`
	Cwd       string    `json:"cwd" binding:"required"`
	CreatedAt time.Time `json:"createdAt" binding:"required"`
	Active    bool      `json:"active" binding:"required"`
	Language  string    `json:"language" binding:"required"`
} //	@name	InterpreterContext

type Context struct {
	logger *slog.Logger

	mu      sync.Mutex
	info    ContextInfo
	uid     uint32
	worker  *worker
	deleted bool
}

type OutputMessage struct {
	Type      string `json:"type" binding:"required"`
	Text      string `json:"text" binding:"required"`
	Name      string `json:"name" binding:"required"`
	Value     string `json:"value" binding:"required"`
	Traceback string `json:"traceback" binding:"required"`
}

type WorkerCommand struct {
	Code string            `json:"code" binding:"required"`
	Envs map[string]string `json:"envs" binding:"required"`
}

type execJob struct {
	code    string
	envs    map[string]string
	timeout time.Duration
	socket  *httpx.WebSocket
	inbound <-chan error
}
