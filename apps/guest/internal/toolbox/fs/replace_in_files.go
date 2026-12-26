// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package fs

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/httpx"
)

const (
	maxReplaceFileMebibytes = 32
	maxReplaceFileBytes     = maxReplaceFileMebibytes << 20
)

var errReplaceTooLarge = fmt.Errorf("text can only be replaced in files of up to %d MiB", maxReplaceFileMebibytes)

// @Summary		Replace text in files
// @Description	Replace text pattern with new value in multiple files
// @Tags			File system
// @Accept			json
// @Produce		json
// @Param			request		body	ReplaceRequest	true	"Replace request"
// @Param			container	query	string			false	"Container to work in; required when several containers are running"
// @Success		200			{array}	ReplaceResult
// @Router			/files/replace [post]
// @id				ReplaceInFiles
func ReplaceInFiles(c *echo.Context) error {
	var req ReplaceRequest
	if err := httpx.BindBody(c, &req); err != nil {
		return httperror.NewInvalidBody(err)
	}

	newValue := ""
	if req.NewValue != nil {
		newValue = *req.NewValue
	}

	results := make([]ReplaceResult, 0, len(req.Files))
	container := guestenv.RequestedContainer(c.Request())
	for _, filePath := range req.Files {
		result := ReplaceResult{File: filePath, Success: true}
		if err := replaceInFile(container, filePath, req.Pattern, newValue); err != nil {
			result.Success = false
			result.Error = err.Error()
		}
		results = append(results, result)
	}

	return c.JSON(http.StatusOK, results)
}

func replaceInFile(container guestenv.Container, filePath, pattern, newValue string) error {
	content, err := readReplaceableFile(filePath)
	if err != nil {
		return err
	}
	occurrences := bytes.Count(content, []byte(pattern))
	if occurrences == 0 {
		return nil
	}
	if len(content)+occurrences*(len(newValue)-len(pattern)) > maxReplaceFileBytes {
		return errReplaceTooLarge
	}
	_, err = writeFile(container, filePath, bytes.NewReader(bytes.ReplaceAll(content, []byte(pattern), []byte(newValue))))
	return err
}

func readReplaceableFile(path string) ([]byte, error) {
	file, _, err := openRegularFile(path)
	if err != nil {
		return nil, err
	}
	content, readErr := io.ReadAll(io.LimitReader(file, maxReplaceFileBytes+1))
	if err := errors.Join(readErr, file.Close()); err != nil {
		return nil, err
	}
	if len(content) > maxReplaceFileBytes {
		return nil, errReplaceTooLarge
	}
	return content, nil
}
