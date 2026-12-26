// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package fs

import (
	"context"
	"errors"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/guest/internal/shell"
)

const (
	procfsRoot = "/proc"
	sysfsRoot  = "/sys"
	devfsRoot  = "/dev"
)

// @Summary		Search files by pattern
// @Description	Search for files matching a specific pattern in a directory
// @Tags			File system
// @Produce		json
// @Param			path		query		string	true	"Directory path to search in"
// @Param			pattern		query		string	true	"File pattern to match (e.g., *.txt, *.go)"
// @Param			container	query		string	false	"Container to work in; required when several containers are running"
// @Success		200			{object}	SearchFilesResponse
// @Header			200			{string}	X-Snapflow-Output-Truncated	"Set to true when the search stopped at the size limit for its results"
// @Router			/files/search [get]
// @id				SearchFiles
func SearchFiles(c *echo.Context) error {
	path := c.QueryParam("path")
	pattern := c.QueryParam("pattern")
	if path == "" || pattern == "" {
		return echo.NewHTTPError(http.StatusBadRequest, errors.New("path and pattern are required").Error())
	}

	root, err := searchRoot(path)
	if err != nil {
		return pathError(err)
	}
	ctx := c.Request().Context()
	search := nameSearch{pattern: pattern, matches: []string{}}
	err = search.walk(ctx, root)
	if ctxErr := ctx.Err(); ctxErr != nil {
		return ctxErr
	}
	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	shell.MarkTruncated(c.Response().Header(), search.truncated)
	return c.JSON(http.StatusOK, SearchFilesResponse{
		Files: search.matches,
	})
}

type nameSearch struct {
	matchBudget
	pattern string
	matches []string
}

func (s *nameSearch) walk(ctx context.Context, root string) error {
	return filepath.WalkDir(root, func(current string, entry fs.DirEntry, err error) error {
		if ctxErr := ctx.Err(); ctxErr != nil {
			return ctxErr
		}
		if err != nil {
			if entry == nil || entry.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if entry.IsDir() && current != root && virtualFilesystem(current) {
			return filepath.SkipDir
		}
		return s.visit(current, entry.Name())
	})
}

func (s *nameSearch) visit(current, name string) error {
	matched, err := filepath.Match(s.pattern, name)
	if err != nil || !matched {
		return err
	}
	if !s.take(len(current)) {
		return filepath.SkipAll
	}
	s.matches = append(s.matches, current)
	return nil
}

func searchRoot(path string) (string, error) {
	root := filepath.Clean(path)
	info, err := os.Lstat(root)
	if err != nil {
		return "", err
	}
	if info.Mode().Type() == fs.ModeSymlink {
		return filepath.EvalSymlinks(root)
	}
	return root, nil
}

func virtualFilesystem(path string) bool {
	absolute, err := filepath.Abs(path)
	if err != nil {
		return false
	}
	switch absolute {
	case procfsRoot, sysfsRoot, devfsRoot:
		return true
	}
	return false
}
