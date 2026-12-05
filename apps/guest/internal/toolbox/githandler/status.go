// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package githandler

import (
	"errors"
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/gitrepo"
)

// @Summary		Get Git status
// @Description	Get the Git status of the repository at the specified path
// @Tags			Git
// @Produce		json
// @Param			path	query		string	true	"Repository path"
// @Success		200		{object}	gitrepo.RepositoryStatus
// @Router			/git/status [get]
// @id				GetStatus
func GetStatus(c *echo.Context) error {
	path := c.QueryParam("path")
	if path == "" {
		return httperror.NewBadRequest(errors.New("path is required"))
	}
	gitService := gitrepo.Service{WorkDir: path}
	status, err := gitService.GetGitStatus(c.Request().Context())
	if err != nil {
		return classifyGitError(err)
	}
	return c.JSON(http.StatusOK, status)
}
