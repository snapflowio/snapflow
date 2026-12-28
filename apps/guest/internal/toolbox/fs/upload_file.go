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
	"io"
	"mime/multipart"
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/guest/internal/guestenv"
)

const uploadFileField = "file"

// @Summary		Upload a file
// @Description	Upload a file to the specified path
// @Tags			File system
// @Accept			multipart/form-data
// @Param			path		query		string	true	"Destination path for the uploaded file"
// @Param			file		formData	file	true	"File to upload"
// @Param			container	query		string	false	"Container to work in; required when several containers are running"
// @Success		200			{object}	map[string]any
// @Router			/files/upload [post]
// @id				UploadFile
func UploadFile(c *echo.Context) (handlerErr error) {
	if err := enableFullDuplex(c); err != nil {
		return fmt.Errorf("enable full-duplex upload: %w", err)
	}
	defer func() {
		handlerErr = errors.Join(handlerErr, drainBody(c))
	}()

	path := c.QueryParam("path")
	if path == "" {
		return badRequest("path is required")
	}

	reader, err := c.Request().MultipartReader()
	if err != nil {
		return badRequest(err.Error())
	}
	part, err := filePart(reader)
	if err != nil {
		return err
	}
	if _, err := writeFile(guestenv.RequestedContainer(c.Request()), path, part); err != nil {
		return badRequest(fmt.Sprintf("save uploaded file: %v", err))
	}

	return c.NoContent(http.StatusOK)
}

func filePart(reader *multipart.Reader) (*multipart.Part, error) {
	for {
		part, err := reader.NextPart()
		if errors.Is(err, io.EOF) {
			return nil, badRequest("file is required")
		}
		if err != nil {
			return nil, badRequest(fmt.Sprintf("read multipart part: %v", err))
		}
		if part.FormName() == uploadFileField {
			return part, nil
		}
	}
}
