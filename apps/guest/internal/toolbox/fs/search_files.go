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
	"path/filepath"

	"github.com/labstack/echo/v5"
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
// @Param			path	query		string	true	"Directory path to search in"
// @Param			pattern	query		string	true	"File pattern to match (e.g., *.txt, *.go)"
// @Success		200		{object}	SearchFilesResponse
// @Router			/files/search [get]
// @id				SearchFiles
func SearchFiles(c *echo.Context) error {
	path := c.QueryParam("path")
	pattern := c.QueryParam("pattern")
	if path == "" || pattern == "" {
		return echo.NewHTTPError(http.StatusBadRequest, errors.New("path and pattern are required").Error())
	}

	ctx := c.Request().Context()
	matches, err := findMatches(ctx, filepath.Clean(path), pattern)
	if ctxErr := ctx.Err(); ctxErr != nil {
		return ctxErr
	}
	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, err.Error())
	}

	return c.JSON(http.StatusOK, SearchFilesResponse{
		Files: matches,
	})
}

func findMatches(ctx context.Context, root, pattern string) ([]string, error) {
	matches := []string{}
	err := filepath.WalkDir(root, func(current string, entry fs.DirEntry, err error) error {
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
		matched, matchErr := filepath.Match(pattern, entry.Name())
		if matchErr != nil {
			return matchErr
		}
		if matched {
			matches = append(matches, current)
		}
		return nil
	})
	return matches, err
}

func virtualFilesystem(path string) bool {
	switch path {
	case procfsRoot, sysfsRoot, devfsRoot:
		return true
	}
	return false
}
