// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package fs

import (
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/guest/internal/guestenv"
)

const defaultFolderMode = 0o755

// @Summary		Create a folder
// @Description	Create a folder with the specified path and optional permissions
// @Tags			File system
// @Accept			json
// @Param			path		query	string	true	"Folder path to create"
// @Param			mode		query	string	false	"Octal permission mode (default: 0755)"
// @Param			container	query	string	false	"Container to work in; required when several containers are running"
// @Success		201
// @Router			/files/folder [post]
// @id				CreateFolder
func CreateFolder(c *echo.Context) error {
	path := c.QueryParam("path")
	if path == "" {
		return badRequest("path is required")
	}

	mode := c.QueryParam("mode")
	var requested uint32
	if mode != "" {
		parsed, err := parseMode(mode)
		if err != nil {
			return err
		}
		requested = parsed
	}

	user, err := guestenv.RequestedContainer(c.Request()).DefaultUser()
	if err != nil {
		return err
	}
	if err := user.MkdirAll(path, defaultFolderMode); err != nil {
		return badRequest(err.Error())
	}
	if mode == "" {
		return c.NoContent(http.StatusCreated)
	}
	if err := changeMode(path, requested); err != nil {
		return err
	}

	return c.NoContent(http.StatusCreated)
}
