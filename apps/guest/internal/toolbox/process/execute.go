// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package process

import (
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/labstack/echo/v5"
	common_errors "github.com/snapflowio/common-go/pkg/errors"
	"github.com/snapflowio/common-go/pkg/toolboxapi"
	"github.com/snapflowio/guest/internal/common"
	"github.com/snapflowio/guest/internal/httpx"
	"github.com/snapflowio/guest/internal/sandbox"
)

// @Summary		Execute a command
// @Description	Execute a shell command and return the output and exit code
// @Tags			Processes
// @Accept			json
// @Produce		json
// @Param			request	body		toolboxapi.ExecuteRequest	true	"Command execution request"
// @Success		200		{object}	toolboxapi.ExecuteResponse
// @Header			200		{string}	X-Snapflow-Output-Truncated	"Set to true when the captured output exceeded the limit and was cut"
// @Router			/process/execute [post]
// @id				ExecuteCommand
func ExecuteCommand(c *echo.Context) error {
	var request toolboxapi.ExecuteRequest
	if err := httpx.BindBody(c, &request); err != nil {
		return common_errors.NewBadRequestError(fmt.Errorf("invalid request body: %w", err))
	}
	if strings.TrimSpace(request.Command) == "" {
		return common_errors.NewBadRequestError(errors.New("command cannot be empty or whitespace-only"))
	}
	if err := common.ValidateEnvKeys(request.Envs); err != nil {
		return common_errors.NewBadRequestError(err)
	}
	user, err := sandbox.ResolveUser(request.User)
	if err != nil {
		return common_errors.NewBadRequestError(err)
	}
	result, err := RunScript(c.Request().Context(), common.ShellScript{
		Script: request.Command,
		Dir:    sandbox.CommandDir(request.Cwd, ""),
		Envs:   request.Envs,
		User:   user,
	}, request.Timeout)
	if err != nil {
		return err
	}
	common.MarkTruncated(c.Response().Header(), result.Truncated)
	return c.JSON(http.StatusOK, toolboxapi.ExecuteResponse{
		ExitCode: result.ExitCode,
		Result:   string(result.Output),
		Stdout:   string(result.Stdout),
		Stderr:   string(result.Stderr),
	})
}
