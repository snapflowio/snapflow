// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package process

import (
	"errors"
	"strings"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/common-go/pkg/toolboxapi"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/httpx"
	"github.com/snapflowio/guest/internal/shell"
)

// @Summary		Execute a command
// @Description	Execute a shell command and return the output and exit code. The response starts at once with whitespace that keeps the connection open, and the JSON result follows when the command has ended.
// @Tags			Processes
// @Accept			json
// @Produce		json
// @Param			request	body		toolboxapi.ExecuteRequest	true	"Command execution request"
// @Success		200		{object}	toolboxapi.ExecuteResponse
// @Router			/process/execute [post]
// @id				ExecuteCommand
func ExecuteCommand(c *echo.Context) error {
	var request toolboxapi.ExecuteRequest
	if err := httpx.BindBody(c, &request); err != nil {
		return httperror.NewInvalidBody(err)
	}
	if strings.TrimSpace(request.Command) == "" {
		return httperror.NewBadRequest(errors.New("command cannot be empty or whitespace-only"))
	}
	if err := shell.ValidateEnvKeys(request.Envs); err != nil {
		return httperror.NewBadRequest(err)
	}
	user, err := guestenv.ResolveUser(request.User)
	if err != nil {
		return httperror.NewBadRequest(err)
	}
	return httpx.RespondAfter(c, func() toolboxapi.ExecuteResponse {
		result := RunScript(c.Request().Context(), shell.Script{
			Script: request.Command,
			Dir:    guestenv.CommandDir(request.Cwd, user),
			Envs:   request.Envs,
			User:   user,
		}, request.Timeout)
		return toolboxapi.ExecuteResponse{
			ExitCode:  result.ExitCode,
			Result:    string(result.Output),
			Stdout:    string(result.Stdout),
			Stderr:    string(result.Stderr),
			TimedOut:  result.TimedOut,
			Truncated: result.Truncated,
		}
	})
}
