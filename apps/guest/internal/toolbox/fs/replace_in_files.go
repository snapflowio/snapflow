// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package fs

import (
	"fmt"
	"net/http"
	"os"
	"strings"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/guest/internal/httpx"
)

// @Summary		Replace text in files
// @Description	Replace text pattern with new value in multiple files
// @Tags			File system
// @Accept			json
// @Produce		json
// @Param			request	body	ReplaceRequest	true	"Replace request"
// @Success		200		{array}	ReplaceResult
// @Router			/files/replace [post]
// @id				ReplaceInFiles
func ReplaceInFiles(c *echo.Context) error {
	var req ReplaceRequest
	if err := httpx.BindBody(c, &req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, fmt.Errorf("invalid request body: %w", err).Error())
	}

	newValue := ""
	if req.NewValue != nil {
		newValue = *req.NewValue
	}

	results := make([]ReplaceResult, 0, len(req.Files))
	for _, filePath := range req.Files {
		result := ReplaceResult{File: filePath, Success: true}
		if err := replaceInFile(filePath, req.Pattern, newValue); err != nil {
			result.Success = false
			result.Error = err.Error()
		}
		results = append(results, result)
	}

	return c.JSON(http.StatusOK, results)
}

func replaceInFile(filePath, pattern, newValue string) error {
	content, err := os.ReadFile(filePath)
	if err != nil {
		return err
	}
	original := string(content)
	if !strings.Contains(original, pattern) {
		return nil
	}
	_, err = writeFile(filePath, strings.NewReader(strings.ReplaceAll(original, pattern, newValue)))
	return err
}
