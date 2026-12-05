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
	common_errors "github.com/snapflowio/common-go/pkg/errors"
	"github.com/snapflowio/guest/internal/common"
	"github.com/snapflowio/guest/internal/httpx"
	"github.com/snapflowio/guest/internal/session"
)

// @Summary		Execute command in session
// @Description	Execute a command within an existing shell session
// @Tags			Processes
// @Accept			json
// @Produce		json
// @Param			sessionId	path		string			true	"Session ID"
// @Param			request		body		ExecuteRequest	true	"Command execution request"
// @Success		200			{object}	ExecuteResponse
// @Success		202			{object}	ExecuteResponse
// @Header			200			{string}	X-Snapflow-Output-Truncated	"Set to true when the returned output is the tail of a longer log"
// @Router			/process/session/{sessionId}/exec [post]
// @id				SessionExecuteCommand
func (s *Controller) SessionExecuteCommand(c *echo.Context) error {
	sessionID := c.Param("sessionId")

	if sessionID == session.EntrypointID {
		return common_errors.NewBadRequestError(errors.New("can't execute command in entrypoint session"))
	}

	var request ExecuteRequest
	if err := httpx.BindBody(c, &request); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, fmt.Errorf("invalid request body: %w", err).Error())
	}

	if strings.TrimSpace(request.Command) == "" {
		return echo.NewHTTPError(http.StatusBadRequest, errors.New("command cannot be empty").Error())
	}

	executeResult, err := s.sessions.Execute(c.Request().Context(), sessionID, "", request.Command, request.RunAsync, request.SuppressInputEcho)
	if err != nil {
		return fmt.Errorf("failed to execute command: %w", err)
	}

	if request.RunAsync {
		return c.JSON(http.StatusAccepted, &ExecuteResponse{
			CommandID: executeResult.CommandID,
		})
	}

	common.MarkTruncated(c.Response().Header(), executeResult.Truncated)
	return c.JSON(http.StatusOK, &ExecuteResponse{
		CommandID: executeResult.CommandID,
		Output:    &executeResult.Output,
		Stdout:    &executeResult.Stdout,
		Stderr:    &executeResult.Stderr,
		ExitCode:  &executeResult.ExitCode,
	})
}
