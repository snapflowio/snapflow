// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package fs

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"path/filepath"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/guest/internal/shell"
)

const (
	binarySniffLength  = 512
	maxSearchLineBytes = 1 << 20
)

// @Summary		Find text in files
// @Description	Search for text pattern within files in a directory
// @Tags			File system
// @Produce		json
// @Param			path		query		string	true	"Directory path to search in"
// @Param			pattern		query		string	true	"Text pattern to search for"
// @Param			container	query		string	false	"Container to work in; required when several containers are running"
// @Success		200			{array}		Match
// @Header			200			{string}	X-Snapflow-Output-Truncated	"Set to true when the search stopped at the size limit for its results or shortened a very long line"
// @Router			/files/find [get]
// @id				FindInFiles
func FindInFiles(c *echo.Context) error {
	path := c.QueryParam("path")
	pattern := c.QueryParam("pattern")
	if path == "" || pattern == "" {
		return badRequest("path and pattern are required")
	}
	root, err := searchRoot(path)
	if err != nil {
		return pathError(err)
	}
	ctx := c.Request().Context()
	search := textSearch{pattern: []byte(pattern), matches: []Match{}}
	err = search.walk(ctx, root)
	if ctxErr := ctx.Err(); ctxErr != nil {
		return ctxErr
	}
	if err != nil {
		return badRequest(err.Error())
	}
	shell.MarkTruncated(c.Response().Header(), search.truncated || search.cutLine)
	return c.JSON(http.StatusOK, search.matches)
}

type textSearch struct {
	matchBudget
	pattern []byte
	matches []Match
	cutLine bool
}

func (s *textSearch) walk(ctx context.Context, root string) error {
	return filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if ctxErr := ctx.Err(); ctxErr != nil {
			return ctxErr
		}
		if err != nil {
			if entry != nil && entry.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if entry.IsDir() && path != root && virtualFilesystem(path) {
			return filepath.SkipDir
		}
		if entry.Type().IsRegular() {
			s.searchFile(path)
		}
		if s.truncated {
			return filepath.SkipAll
		}
		return nil
	})
}

func (s *textSearch) searchFile(path string) {
	file, _, err := openRegularFile(path)
	if err != nil {
		return
	}
	defer file.Close()
	reader := bufio.NewReader(file)
	head, err := reader.Peek(binarySniffLength)
	if (err != nil && !errors.Is(err, io.EOF)) || len(head) == 0 || bytes.IndexByte(head, 0) >= 0 {
		return
	}
	line := searchedLine{pattern: s.pattern}
	for number := 1; line.read(reader); number++ {
		if !line.matched {
			continue
		}
		s.cutLine = s.cutLine || line.cut
		if !s.add(Match{File: path, Line: number, Content: string(line.content)}) {
			return
		}
	}
}

func (s *textSearch) add(match Match) bool {
	if !s.take(len(match.File) + len(match.Content)) {
		return false
	}
	s.matches = append(s.matches, match)
	return true
}
