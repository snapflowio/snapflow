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
	"strings"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/guest/internal/guestenv"
	"golang.org/x/sys/unix"
)

const (
	uploadFieldPrefix = "files["
	pathFieldSuffix   = "].path"
	fileFieldSuffix   = "].file"
)

type fileResult struct {
	Path  string `json:"path"`
	Bytes int64  `json:"bytes"`
}

type bulkUpload struct {
	container    guestenv.Container
	destinations map[string]string
	errors       []string
	files        []fileResult
}

// @Summary		Upload multiple files
// @Description	Upload multiple files with their destination paths
// @Tags			File system
// @Accept			multipart/form-data
// @Param			container	query	string	false	"Container to work in; required when several containers are running"
// @Success		200
// @Router			/files/bulk-upload [post]
// @id				UploadFiles
func UploadFiles(c *echo.Context) error {
	if err := enableFullDuplex(c); err != nil {
		return fmt.Errorf("enable full-duplex upload: %w", err)
	}
	reader, err := c.Request().MultipartReader()
	if err != nil {
		if drainErr := drainBody(c); drainErr != nil {
			return errors.Join(err, drainErr)
		}
		return badRequest("invalid multipart form")
	}
	upload := &bulkUpload{container: guestenv.RequestedContainer(c.Request()), destinations: make(map[string]string)}
	upload.consume(reader)
	if err := drainBody(c); err != nil {
		upload.fail("draining request body: %v", err)
	}
	if len(upload.errors) > 0 {
		return badRequest(strings.Join(upload.errors, "; "))
	}
	return c.JSON(http.StatusOK, map[string]any{"files": upload.files})
}

func (u *bulkUpload) fail(format string, args ...any) {
	u.errors = append(u.errors, fmt.Sprintf(format, args...))
}

func (u *bulkUpload) consume(reader *multipart.Reader) {
	for {
		part, err := reader.NextPart()
		if errors.Is(err, io.EOF) {
			return
		}
		if err != nil {
			u.fail("reading part: %v", err)
			return
		}
		name := part.FormName()
		switch {
		case strings.HasSuffix(name, pathFieldSuffix):
			u.readPathPart(fieldIndex(name), part)
		case strings.HasSuffix(name, fileFieldSuffix):
			u.writeFilePart(fieldIndex(name), part)
		}
	}
}

func (u *bulkUpload) readPathPart(index string, part io.Reader) {
	data, err := io.ReadAll(io.LimitReader(part, unix.PathMax+1))
	if err != nil {
		u.fail("path[%s]: %v", index, err)
		return
	}
	if len(data) > unix.PathMax {
		u.fail("path[%s]: path too long", index)
		return
	}
	destination := strings.TrimSpace(string(data))
	if destination == "" {
		u.fail("path[%s]: empty path", index)
		return
	}
	u.destinations[index] = destination
}

func (u *bulkUpload) writeFilePart(index string, part io.Reader) {
	destination, ok := u.destinations[index]
	if !ok {
		u.fail("file[%s]: missing .path metadata", index)
		return
	}
	written, err := writeFile(u.container, destination, part)
	if err != nil {
		u.fail("%s: %v", destination, err)
		return
	}
	u.files = append(u.files, fileResult{Path: destination, Bytes: written})
}

func drainBody(c *echo.Context) error {
	bytesDrained, err := io.Copy(io.Discard, c.Request().Body)
	if err != nil {
		return fmt.Errorf("drain request body after %d bytes: %w", bytesDrained, err)
	}
	return nil
}

func enableFullDuplex(c *echo.Context) error {
	err := http.NewResponseController(c.Response()).EnableFullDuplex()
	if errors.Is(err, http.ErrNotSupported) {
		return nil
	}
	return err
}

func fieldIndex(fieldName string) string {
	index := strings.TrimPrefix(fieldName, uploadFieldPrefix)
	return strings.TrimSuffix(strings.TrimSuffix(index, pathFieldSuffix), fileFieldSuffix)
}
