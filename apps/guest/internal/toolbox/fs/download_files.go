// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package fs

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/httpx"
)

// @Summary		Download multiple files
// @Description	Download multiple files by providing their paths. Successful files are returned as multipart parts named `file`. Per-file failures are returned as multipart parts named `error` with JSON payloads shaped like ErrorResponse.
// @Tags			File system
// @Accept			json
// @Produce		multipart/form-data
// @Param			downloadFiles	body		FilesDownloadRequest	true	"Paths of files to download"
// @Param			container		query		string					false	"Container to work in; required when several containers are running"
// @Success		200				{object}	map[string]any			"Multipart response with file parts and JSON error parts"
// @Router			/files/bulk-download [post]
// @id				DownloadFiles
func DownloadFiles(c *echo.Context) error {
	var req FilesDownloadRequest
	if err := httpx.BindBody(c, &req); err != nil || len(req.Paths) == 0 {
		return badRequest("request body must be {\"paths\": [ ... ]} and non-empty")
	}

	mw := multipart.NewWriter(c.Response())
	c.Response().Header().Set(echo.HeaderContentType, mw.FormDataContentType())

	for _, path := range req.Paths {
		if err := writeDownload(c, mw, path); err != nil {
			return err
		}
	}

	if err := mw.Close(); err != nil {
		return fmt.Errorf("close multipart writer: %w", err)
	}
	return flushResponse(c)
}

func flushResponse(c *echo.Context) error {
	return http.NewResponseController(c.Response()).Flush()
}

func writeDownload(c *echo.Context, mw *multipart.Writer, path string) error {
	file, info, downloadErr := openDownloadFile(c, path)
	if downloadErr != nil {
		return writeErrorPart(mw, path, *downloadErr)
	}
	writeErr := writeFilePart(mw, path, file, info.Size())
	if err := errors.Join(writeErr, file.Close()); err != nil {
		return fmt.Errorf("write downloaded file %q: %w", path, err)
	}
	return nil
}

func writeFilePart(mw *multipart.Writer, path string, r io.Reader, size int64) error {
	ctype := mime.TypeByExtension(filepath.Ext(path))
	if ctype == "" {
		ctype = echo.MIMEOctetStream
	}

	hdr := textproto.MIMEHeader{}
	hdr.Set(echo.HeaderContentType, ctype)
	hdr.Set(echo.HeaderContentDisposition, multipartContentDisposition("file", path))
	hdr.Set(echo.HeaderContentLength, strconv.FormatInt(size, 10))

	part, err := mw.CreatePart(hdr)
	if err != nil {
		return err
	}

	if written, err := io.CopyN(part, r, size); err != nil {
		return fmt.Errorf("wrote %d bytes for %q, expected %d: %w", written, path, size, err)
	}
	return nil
}

func writeErrorPart(mw *multipart.Writer, path string, errorResponse httperror.Response) error {
	payload, err := json.Marshal(errorResponse)
	if err != nil {
		return err
	}

	hdr := textproto.MIMEHeader{}
	hdr.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	hdr.Set(echo.HeaderContentDisposition, multipartContentDisposition("error", path))

	part, err := mw.CreatePart(hdr)
	if err != nil {
		return err
	}
	if _, err := part.Write(payload); err != nil {
		return err
	}
	return nil
}

func openDownloadFile(ctx *echo.Context, path string) (*os.File, os.FileInfo, *httperror.Response) {
	if path == "" {
		errorResponse := newFileDownloadErrorResponse(
			ctx,
			path,
			http.StatusBadRequest,
			"INVALID_FILE_PATH",
			"invalid file path: path is empty",
		)
		return nil, nil, &errorResponse
	}

	file, info, err := openRegularFile(path)
	if err != nil {
		statusCode, errorCode, message := classifyDownloadError(path, err)
		errorResponse := newFileDownloadErrorResponse(ctx, path, statusCode, errorCode, message)
		return nil, nil, &errorResponse
	}
	return file, info, nil
}

func multipartContentDisposition(formName, path string) string {
	return mime.FormatMediaType("form-data", map[string]string{"name": formName, "filename": path})
}

func classifyDownloadError(path string, err error) (int, string, string) {
	if errors.Is(err, os.ErrNotExist) {
		return http.StatusNotFound, "FILE_NOT_FOUND", fmt.Sprintf("file not found: %s", path)
	}

	if errors.Is(err, os.ErrPermission) {
		return http.StatusForbidden, "FILE_ACCESS_DENIED", fmt.Sprintf("permission denied: %s", path)
	}

	if errors.Is(err, os.ErrInvalid) || errors.Is(err, errNotRegularFile) {
		return http.StatusBadRequest, "INVALID_FILE_PATH", fmt.Sprintf("invalid file path: %v", err)
	}

	return http.StatusInternalServerError, "FILE_READ_FAILED", fmt.Sprintf("failed to open file: %v", err)
}

func newFileDownloadErrorResponse(
	ctx *echo.Context,
	path string,
	statusCode int,
	code string,
	message string,
) httperror.Response {
	return httperror.Response{
		StatusCode: statusCode,
		Message:    message,
		Code:       code,
		Timestamp:  time.Now().UTC(),
		Path:       path,
		Method:     ctx.Request().Method,
	}
}
