// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package git

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	gogit "github.com/go-git/go-git/v5"
	githttp "github.com/go-git/go-git/v5/plumbing/transport/http"
	"github.com/labstack/echo/v5"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/gitrepo"
	"github.com/snapflowio/guest/internal/httpx"
)

func basicAuth(username, password *string) *githttp.BasicAuth {
	if username == nil || password == nil {
		return nil
	}
	return &githttp.BasicAuth{Username: *username, Password: *password}
}

func remoteOperation(c *echo.Context, operation func(*gitrepo.Service, context.Context, *githttp.BasicAuth) error) error {
	var req RepoRequest
	if err := httpx.BindBody(c, &req); err != nil {
		return httperror.NewInvalidBody(fmt.Errorf("invalid request body: %w", err))
	}
	gitService := gitrepo.Service{WorkDir: req.Path}
	if err := operation(&gitService, c.Request().Context(), basicAuth(req.Username, req.Password)); err != nil && !errors.Is(err, gogit.NoErrAlreadyUpToDate) {
		return classifyGitError(err)
	}
	return c.NoContent(http.StatusOK)
}
