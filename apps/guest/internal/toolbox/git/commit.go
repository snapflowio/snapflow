// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package git

import (
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/gitrepo"
	"github.com/snapflowio/guest/internal/httpx"
)

// @Summary		Commit changes
// @Description	Commit staged changes to the Git repository
// @Tags			Git
// @Accept			json
// @Produce		json
// @Param			request	body		CommitRequest	true	"Commit request"
// @Success		200		{object}	CommitResponse
// @Router			/git/commit [post]
// @id				CommitChanges
func CommitChanges(c *echo.Context) error {
	var req CommitRequest
	if err := httpx.BindBody(c, &req); err != nil {
		return httperror.NewInvalidBody(err)
	}

	gitService := gitrepo.Service{
		WorkDir: req.Path,
	}

	commitSha, err := gitService.Commit(c.Request().Context(), gitrepo.CommitOptions{
		Message:    req.Message,
		Author:     req.Author,
		Email:      req.Email,
		AllowEmpty: req.AllowEmpty,
	})
	if err != nil {
		return classifyGitError(err)
	}

	return c.JSON(http.StatusOK, CommitResponse{
		Hash: commitSha,
	})
}
