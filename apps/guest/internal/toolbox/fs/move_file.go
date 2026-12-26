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

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/guest/internal/guestenv"
	"golang.org/x/sys/unix"
)

const (
	destinationInsideSourceMessage = "destination is inside the source"
	destinationExistsMessage       = "destination already exists"
	stagingPattern                 = ".snapflow-move-*"
)

// @Summary		Move or rename file/directory
// @Description	Move or rename a file or directory from source to destination
// @Tags			File system
// @Param			source		query	string	true	"Source file or directory path"
// @Param			destination	query	string	true	"Destination file or directory path"
// @Param			container	query	string	false	"Container to work in; required when several containers are running"
// @Success		200
// @Router			/files/move [post]
// @id				MoveFile
func MoveFile(c *echo.Context) error {
	source, destination, err := moveTargets(c.QueryParam("source"), c.QueryParam("destination"))
	if err != nil {
		return err
	}
	err = renameToFree(source, destination)
	switch {
	case err == nil:
		return c.NoContent(http.StatusOK)
	case !errors.Is(err, unix.EXDEV):
		return moveError(err)
	}
	if err := copyToFree(source, destination); err != nil {
		return moveError(err)
	}
	if err := os.RemoveAll(source); err != nil {
		return c.JSON(http.StatusOK, map[string]any{
			"message": "file copied successfully but source could not be deleted",
			"error":   fmt.Sprintf("failed to delete source: %v", err),
		})
	}
	return c.NoContent(http.StatusOK)
}

func renameToFree(source, destination string) error {
	err := unix.Renameat2(unix.AT_FDCWD, source, unix.AT_FDCWD, destination, unix.RENAME_NOREPLACE)
	if errors.Is(err, unix.EINVAL) {
		return os.Rename(source, destination)
	}
	return err
}

func copyToFree(source, destination string) (returnErr error) {
	staging, err := os.MkdirTemp(filepath.Dir(destination), stagingPattern)
	if err != nil {
		return err
	}
	defer func() {
		returnErr = errors.Join(returnErr, os.RemoveAll(staging))
	}()
	copied := filepath.Join(staging, filepath.Base(destination))
	if err := copyTree(source, copied); err != nil {
		return err
	}
	return renameToFree(copied, destination)
}

func moveError(err error) error {
	if errors.Is(err, os.ErrExist) {
		return echo.NewHTTPError(http.StatusConflict, destinationExistsMessage)
	}
	return pathError(fmt.Errorf("move the file: %w", err))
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
	if guestenv.Within(source, destination) {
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
		return echo.NewHTTPError(http.StatusConflict, destinationExistsMessage)
	case errors.Is(err, os.ErrNotExist):
		return nil
	default:
		return badRequest(err.Error())
	}
}
