// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package git

import (
	"errors"
	"fmt"
	"net/http"

	"github.com/labstack/echo/v5"
	common_errors "github.com/snapflowio/common-go/pkg/errors"
	"github.com/snapflowio/guest/internal/git"
	"github.com/snapflowio/guest/internal/httpx"
)

const (
	defaultHistoryLimit = 50
	maximumHistoryLimit = 500
)

type GitHistoryRequest struct {
	Path   string `query:"path"`
	Limit  int    `query:"limit"`
	Offset int    `query:"offset"`
}

func (r *GitHistoryRequest) window() (int, int, error) {
	if r.Path == "" {
		return 0, 0, errors.New("path is required")
	}
	if r.Offset < 0 {
		return 0, 0, errors.New("offset must not be negative")
	}
	if r.Limit < 0 || r.Limit > maximumHistoryLimit {
		return 0, 0, fmt.Errorf("limit must be between 1 and %d", maximumHistoryLimit)
	}
	if r.Limit == 0 {
		return r.Offset, defaultHistoryLimit, nil
	}
	return r.Offset, r.Limit, nil
}

// @Summary		Get commit history
// @Description	Get one page of the commit history reachable from HEAD, newest first. A page shorter than the limit is the last one.
// @Tags			Git
// @Produce		json
// @Param			path	query	string	true	"Repository path"
// @Param			limit	query	int		false	"Commits per page (1-500, default 50)"
// @Param			offset	query	int		false	"Commits to skip before the page (default 0)"
// @Success		200		{array}	git.GitCommitInfo
// @Router			/git/history [get]
// @id				GetCommitHistory
func GetCommitHistory(c *echo.Context) error {
	var request GitHistoryRequest
	if err := httpx.BindQuery(c, &request); err != nil {
		return common_errors.NewBadRequestError(err)
	}
	offset, limit, err := request.window()
	if err != nil {
		return common_errors.NewBadRequestError(err)
	}

	gitService := git.Service{WorkDir: request.Path}
	history, err := gitService.Log(offset, limit)
	if err != nil {
		return classifyGitError(err)
	}
	return c.JSON(http.StatusOK, history)
}
