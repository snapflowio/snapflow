// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package session

import (
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/httpx"
	"github.com/snapflowio/guest/internal/sessions"
)

// @Summary		Execute command in session
// @Description	Execute a command within an existing shell session. A synchronous response starts at once with whitespace that keeps the connection open, and the JSON result follows when the command has ended; failure says why the result of a started command is missing.
// @Tags			Processes
// @Accept			json
// @Produce		json
// @Param			sessionId	path		string			true	"Session ID"
// @Param			request		body		ExecuteRequest	true	"Command execution request"
// @Success		200			{object}	ExecuteResponse
// @Success		202			{object}	ExecuteResponse
// @Router			/process/session/{sessionId}/exec [post]
// @id				SessionExecuteCommand
func (s *Controller) SessionExecuteCommand(c *echo.Context) error {
	sessionID := c.Param("sessionId")

	if sessionID == sessions.EntrypointID {
		return httperror.NewBadRequest(errors.New("can't execute command in entrypoint session"))
	}

	var request ExecuteRequest
	if err := httpx.BindBody(c, &request); err != nil {
		return httperror.NewInvalidBody(err)
	}

	if strings.TrimSpace(request.Command) == "" {
		return echo.NewHTTPError(http.StatusBadRequest, errors.New("command cannot be empty").Error())
	}

	started, err := s.sessions.Execute(sessionID, "", request.Command, request.RunAsync, request.SuppressInputEcho)
	if err != nil {
		return fmt.Errorf("failed to execute command: %w", err)
	}

	if request.RunAsync {
		return c.JSON(http.StatusAccepted, &ExecuteResponse{
			CommandID: started.ID(),
		})
	}

	return httpx.RespondAfter(c, func() ExecuteResponse {
		execution, err := started.Wait(c.Request().Context())
		if err != nil {
			return ExecuteResponse{CommandID: started.ID(), Failure: executeFailure(err)}
		}
		return ExecuteResponse{
			CommandID: started.ID(),
			Output:    &execution.Output,
			Stdout:    &execution.Stdout,
			Stderr:    &execution.Stderr,
			ExitCode:  &execution.ExitCode,
			Truncated: execution.Truncated,
		}
	})
}

func executeFailure(err error) *ExecuteFailure {
	cause, ok := errors.AsType[*httperror.Error](err)
	if !ok {
		return executeFailure(httperror.NewInternal(err))
	}
	return &ExecuteFailure{StatusCode: cause.StatusCode, Code: cause.Code, Message: cause.Message}
}
