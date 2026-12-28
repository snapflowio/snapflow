// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package toolbox

import (
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/common-go/pkg/toolboxapi"
	"github.com/snapflowio/guest/internal/guestenv"
)

// @Summary		Get working directory
// @Description	Get the current working directory path. This is default directory used for running commands.
// @Tags			Sandbox info
// @Produce		json
// @Success		200	{object}	WorkDirResponse
// @Router			/work-dir [get]
// @id				GetWorkDir
func (s *Server) GetWorkDir(ctx *echo.Context) error {
	user, err := guestenv.DefaultUser()
	if err != nil {
		return err
	}
	return ctx.JSON(http.StatusOK, WorkDirResponse{Dir: guestenv.WorkDir(user)})
}

// @Summary		Get user home directory
// @Description	Get the current user home directory path.
// @Tags			Sandbox info
// @Produce		json
// @Success		200	{object}	UserHomeDirResponse
// @Router			/user-home-dir [get]
// @id				GetUserHomeDir
func (s *Server) GetUserHomeDir(ctx *echo.Context) error {
	user, err := guestenv.DefaultUser()
	if err != nil {
		return err
	}
	userHomeDirResponse := UserHomeDirResponse{
		Dir: user.Home,
	}

	return ctx.JSON(http.StatusOK, userHomeDirResponse)
}

// @Summary		Get version
// @Description	Get the current daemon version
// @Tags			Sandbox info
// @Produce		json
// @Success		200	{object}	toolboxapi.VersionResponse
// @Router			/version [get]
// @id				GetVersion
func (s *Server) GetVersion(ctx *echo.Context) error {
	return ctx.JSON(http.StatusOK, toolboxapi.VersionResponse{Version: s.cfg.Version})
}
