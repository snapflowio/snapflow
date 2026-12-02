// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package coderun

import (
	"net/http"

	"github.com/labstack/echo/v5"
	common_errors "github.com/snapflowio/common-go/pkg/errors"
	"github.com/snapflowio/guest/internal/common"
	"github.com/snapflowio/guest/internal/httpx"
	"github.com/snapflowio/guest/internal/sandbox"
	"github.com/snapflowio/guest/internal/toolbox/process"
)

// @Summary		Execute code
// @Description	Execute Python, JavaScript, or TypeScript code and return output, exit code, and artifacts
// @Tags			Processes
// @Accept			json
// @Produce		json
// @Param			request	body		CodeRunRequest	true	"Code execution request"
// @Success		200		{object}	CodeRunResponse
// @Header			200		{string}	X-Snapflow-Output-Truncated	"Set to true when the captured output exceeded the limit and was cut"
// @Router			/process/code-run [post]
// @id				CodeRun
func CodeRun(c *echo.Context) error {
	var request CodeRunRequest
	if err := httpx.BindBody(c, &request); err != nil {
		return common_errors.NewInvalidBodyRequestError(err)
	}
	command, err := runCommand(request.Language, request.Code, request.Argv)
	if err != nil {
		return common_errors.NewBadRequestError(err)
	}
	if err := common.ValidateEnvKeys(request.Envs); err != nil {
		return common_errors.NewBadRequestError(err)
	}
	user, err := sandbox.DefaultUser()
	if err != nil {
		return common_errors.NewBadRequestError(err)
	}
	result, err := process.RunScript(c.Request().Context(), common.ShellScript{
		Script: command,
		Dir:    sandbox.WorkDir(""),
		Envs:   request.Envs,
		User:   user,
	}, request.Timeout)
	if err != nil {
		return err
	}
	output, artifacts := ParseArtifacts(string(result.Output))
	stdout, _ := ParseArtifacts(string(result.Stdout))
	common.MarkTruncated(c.Response().Header(), result.Truncated)
	return c.JSON(http.StatusOK, CodeRunResponse{
		ExitCode:  result.ExitCode,
		Result:    output,
		Stdout:    stdout,
		Stderr:    string(result.Stderr),
		Artifacts: artifacts,
	})
}
