// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package coderun

import (
	"log/slog"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/httpx"
	"github.com/snapflowio/guest/internal/shell"
	"github.com/snapflowio/guest/internal/toolbox/process"
)

// @Summary		Execute code
// @Description	Execute Python, JavaScript, or TypeScript code and return output, exit code, and artifacts. The response starts at once with whitespace that keeps the connection open, and the JSON result follows when the code has ended.
// @Tags			Processes
// @Accept			json
// @Produce		json
// @Param			request	body		Request	true	"Code execution request"
// @Success		200		{object}	Response
// @Router			/process/code-run [post]
// @id				CodeRun
func CodeRun(c *echo.Context) error {
	var request Request
	if err := httpx.BindBody(c, &request); err != nil {
		return httperror.NewInvalidBody(err)
	}
	command, err := runCommand(request.Language, request.Code, request.Argv)
	if err != nil {
		return httperror.NewBadRequest(err)
	}
	if err := shell.ValidateEnvKeys(request.Envs); err != nil {
		return httperror.NewBadRequest(err)
	}
	user, err := guestenv.DefaultUser()
	if err != nil {
		return httperror.NewBadRequest(err)
	}
	return httpx.RespondAfter(c, func() Response {
		result := process.RunScript(c.Request().Context(), shell.Script{
			Script: command,
			Dir:    guestenv.WorkDir(user),
			Envs:   request.Envs,
			User:   user,
		}, request.Timeout)
		output, artifacts, err := ParseArtifacts(string(result.Output))
		if err != nil {
			c.Logger().Warn("code run artifacts were dropped", slog.String("error", err.Error()))
		}
		stdout := StripArtifacts(string(result.Stdout))
		return Response{
			ExitCode:  result.ExitCode,
			Result:    output,
			Stdout:    stdout,
			Stderr:    string(result.Stderr),
			TimedOut:  result.TimedOut,
			Truncated: result.Truncated,
			Artifacts: artifacts,
		}
	})
}
