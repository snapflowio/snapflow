// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package pty

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/httpx"
)

func NewController(logger *slog.Logger) *Controller {
	return &Controller{
		logger:   logger.With(slog.String("component", "PTY_controller")),
		sessions: NewPTYManager(),
	}
}

func sessionInfo(req CreateRequest, user guestenv.User) SessionInfo {
	info := SessionInfo{
		ID:        req.ID,
		Cwd:       req.Cwd,
		Envs:      req.Envs,
		Cols:      defaultCols,
		Rows:      defaultRows,
		CreatedAt: time.Now(),
		LazyStart: req.LazyStart,
	}
	if info.Cwd == "" {
		info.Cwd = guestenv.WorkDir(user)
	}
	if info.Envs == nil {
		info.Envs = make(map[string]string, 1)
	}
	if info.Envs[terminalEnvironment] == "" {
		info.Envs[terminalEnvironment] = defaultTerminal
	}
	if req.Cols != nil {
		info.Cols = *req.Cols
	}
	if req.Rows != nil {
		info.Rows = *req.Rows
	}
	return info
}

// @Summary		Create a new PTY session
// @Description	Create a new pseudo-terminal session with specified configuration
// @Tags			Processes
// @Accept			json
// @Produce		json
// @Param			request	body		CreateRequest	true	"PTY session creation request"
// @Success		201		{object}	CreateResponse
// @Router			/process/pty [post]
// @id				CreatePtySession
func (p *Controller) CreatePTYSession(c *echo.Context) error {
	var req CreateRequest
	if err := httpx.BindBody(c, &req); err != nil {
		return httperror.NewInvalidBody(err)
	}

	if req.ID == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "session ID is required")
	}

	user, err := guestenv.DefaultUser()
	if err != nil {
		p.logger.Error("failed to resolve the sandbox user", "error", err)
		return echo.NewHTTPError(http.StatusInternalServerError, "failed to resolve the sandbox user")
	}
	if err := guestenv.CheckDir(req.Cwd); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}
	info := sessionInfo(req, user)
	session := &Session{
		info:     info,
		clients:  make(map[string]*httpx.WebSocketQueue),
		logger:   p.logger.With(slog.String("sessionId", req.ID)),
		registry: p.sessions,
	}

	if !p.sessions.Add(session) {
		return echo.NewHTTPError(http.StatusConflict, fmt.Sprintf("PTY session with ID '%s' already exists", req.ID))
	}

	if !req.LazyStart {
		if err := session.start(); err != nil {
			p.sessions.Delete(req.ID)
			p.logger.Error("failed to start PTY at create", "error", err)
			return echo.NewHTTPError(http.StatusInternalServerError, "failed to start PTY session")
		}
	}

	return c.JSON(http.StatusCreated, CreateResponse{SessionID: req.ID})
}

// @Summary		List all PTY sessions
// @Description	Get a list of all active pseudo-terminal sessions
// @Tags			Processes
// @Produce		json
// @Success		200	{object}	ListResponse
// @Router			/process/pty [get]
// @id				ListPtySessions
func (p *Controller) ListPTYSessions(c *echo.Context) error {
	return c.JSON(http.StatusOK, ListResponse{Sessions: p.sessions.List()})
}

// @Summary		Get PTY session information
// @Description	Get detailed information about a specific pseudo-terminal session
// @Tags			Processes
// @Produce		json
// @Param			sessionId	path		string	true	"PTY session ID"
// @Success		200			{object}	SessionInfo
// @Router			/process/pty/{sessionId} [get]
// @id				GetPtySession
func (p *Controller) GetPTYSession(c *echo.Context) error {
	id := c.Param("sessionId")
	if id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "session ID is required")
	}

	if s, ok := p.sessions.Get(id); ok {
		return c.JSON(http.StatusOK, s.Info())
	}
	return echo.NewHTTPError(http.StatusNotFound, "PTY session not found")
}

// @Summary		Delete a PTY session
// @Description	Delete a pseudo-terminal session and terminate its process
// @Tags			Processes
// @Produce		json
// @Param			sessionId	path		string	true	"PTY session ID"
// @Success		200			{object}	map[string]any
// @Router			/process/pty/{sessionId} [delete]
// @id				DeletePtySession
func (p *Controller) DeletePTYSession(c *echo.Context) error {
	id := c.Param("sessionId")
	if id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "session ID is required")
	}

	if s, ok := p.sessions.Delete(id); ok {
		s.kill()
		p.logger.Debug("Deleted PTY session", "sessionId", id)
		return c.JSON(http.StatusOK, map[string]any{"message": "PTY session deleted"})
	}
	return echo.NewHTTPError(http.StatusNotFound, "PTY session not found")
}

// @Summary		Connect to PTY session via WebSocket
// @Description	Establish a WebSocket connection to interact with a pseudo-terminal session
// @Tags			Processes
// @Param			sessionId	path	string	true	"PTY session ID"
// @Success		101			"Switching Protocols - WebSocket connection established"
// @Router			/process/pty/{sessionId}/connect [get]
// @id				ConnectPtySession
func (p *Controller) ConnectPTYSession(c *echo.Context) error {
	id := c.Param("sessionId")
	if id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "session ID is required")
	}

	ws, err := httpx.UpgradeWebSocket(c.Response(), c.Request(), httpx.WebSocketOptions{WriteTimeout: writeWait})
	if err != nil {
		p.logger.Error("ws upgrade failed", "error", err)
		return echo.NewHTTPError(http.StatusBadRequest, "websocket upgrade failed").Wrap(err)
	}

	session, err := p.sessions.VerifyPTYSessionReady(id)
	if err != nil {
		p.logger.Debug("failed to connect to PTY session", "sessionId", id, "error", err)
		failure, marshalErr := json.Marshal(controlMessage{
			Type:   controlMessageType,
			Status: errorStatus,
			Error:  "Failed to connect to PTY session: " + err.Error(),
		})
		if marshalErr != nil {
			return errors.Join(marshalErr, ws.CloseNow())
		}
		return errors.Join(ws.Write(httpx.TextMessage, failure), ws.Close(httpx.ClosePolicyViolation, ""))
	}

	session.attachWebSocket(ws)
	return nil
}

// @Summary		Resize a PTY session
// @Description	Resize the terminal dimensions of a pseudo-terminal session
// @Tags			Processes
// @Accept			json
// @Produce		json
// @Param			sessionId	path		string			true	"PTY session ID"
// @Param			request		body		ResizeRequest	true	"Resize request with new dimensions"
// @Success		200			{object}	SessionInfo
// @Router			/process/pty/{sessionId}/resize [post]
// @id				ResizePtySession
func (p *Controller) ResizePTYSession(c *echo.Context) error {
	id := c.Param("sessionId")
	if id == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "session ID is required")
	}

	var req ResizeRequest
	if err := httpx.BindBody(c, &req); err != nil {
		return httperror.NewInvalidBody(err)
	}

	session, err := p.sessions.VerifyPTYSessionForResize(id)
	if err != nil {
		return echo.NewHTTPError(http.StatusGone, err.Error())
	}

	if err := session.resize(req.Cols, req.Rows); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}
	p.logger.Debug("Resized PTY session", "sessionId", id, "cols", req.Cols, "rows", req.Rows)

	updatedInfo := session.Info()
	return c.JSON(http.StatusOK, updatedInfo)
}
