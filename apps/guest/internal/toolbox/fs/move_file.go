// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package fs

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"syscall"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/guest/internal/sandbox"
)

const destinationInsideSourceMessage = "destination is inside the source"

// @Summary		Move or rename file/directory
// @Description	Move or rename a file or directory from source to destination
// @Tags			File system
// @Param			source		query	string	true	"Source file or directory path"
// @Param			destination	query	string	true	"Destination file or directory path"
// @Success		200
// @Router			/files/move [post]
// @id				MoveFile
func MoveFile(c *echo.Context) error {
	source, destination, err := moveTargets(c.QueryParam("source"), c.QueryParam("destination"))
	if err != nil {
		return err
	}
	err = os.Rename(source, destination)
	switch {
	case err == nil:
		return c.NoContent(http.StatusOK)
	case !errors.Is(err, syscall.EXDEV):
		return pathError(err)
	}
	if err := copyTree(source, destination); err != nil {
		if cleanupErr := os.RemoveAll(destination); cleanupErr != nil {
			err = errors.Join(err, fmt.Errorf("remove partial destination: %w", cleanupErr))
		}
		return badRequest(fmt.Sprintf("failed to move file: %v", err))
	}
	if err := os.RemoveAll(source); err != nil {
		return c.JSON(http.StatusOK, map[string]any{
			"message": "file copied successfully but source could not be deleted",
			"error":   fmt.Sprintf("failed to delete source: %v", err),
		})
	}
	return c.NoContent(http.StatusOK)
}

func moveTargets(sourcePath, destinationPath string) (string, string, error) {
	if sourcePath == "" || destinationPath == "" {
		return "", "", badRequest("source and destination paths are required")
	}
	source, err := filepath.Abs(sourcePath)
	if err != nil {
		return "", "", badRequest("invalid source path")
	}
	destination, err := filepath.Abs(destinationPath)
	if err != nil {
		return "", "", badRequest("invalid destination path")
	}
	if _, err := os.Lstat(source); err != nil {
		return "", "", pathError(err)
	}
	if sandbox.Within(source, destination) {
		return "", "", badRequest(destinationInsideSourceMessage)
	}
	if err := requireFreeDestination(destination); err != nil {
		return "", "", err
	}
	return source, destination, nil
}

func requireFreeDestination(destination string) error {
	parentInfo, err := os.Stat(filepath.Dir(destination))
	if err != nil {
		return pathError(err)
	}
	if !parentInfo.IsDir() {
		return badRequest("destination parent must be a directory")
	}
	_, err = os.Lstat(destination)
	switch {
	case err == nil:
		return echo.NewHTTPError(http.StatusConflict, "destination already exists")
	case errors.Is(err, os.ErrNotExist):
		return nil
	default:
		return badRequest(err.Error())
	}
}
