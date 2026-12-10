// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package computeruse

import (
	"fmt"
	"math"
	"net/http"
	"strconv"

	"github.com/snapflowio/computer-use/plugin"

	"github.com/labstack/echo/v5"
)

const (
	showCursorParameter       = "showCursor"
	formatParameter           = "format"
	qualityParameter          = "quality"
	scaleParameter            = "scale"
	regionXParameter          = "x"
	regionYParameter          = "y"
	regionWidthParameter      = "width"
	regionHeightParameter     = "height"
	defaultScreenshotFormat   = "png"
	defaultCompressionQuality = 85
	minimumCompressionQuality = 1
	maximumCompressionQuality = 100
	defaultScreenshotScale    = 1.0
	minimumScreenshotScale    = 0.1
	maximumScreenshotScale    = 1.0
	floatBitSize              = 64
)

type compression struct {
	format  string
	quality int
	scale   float64
}

func queryValue(c *echo.Context, key string) (string, bool) {
	return c.QueryParam(key), c.QueryParams().Has(key)
}

func parseRequiredIntQuery(c *echo.Context, key string, minimum, maximum int) (int, error) {
	value, ok := queryValue(c, key)
	if !ok {
		return 0, fmt.Errorf("missing required query parameter: %s", key)
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return 0, fmt.Errorf("invalid query parameter %s: must be an integer", key)
	}
	if parsed < minimum || parsed > maximum {
		return 0, fmt.Errorf("invalid query parameter %s: must be between %d and %d", key, minimum, maximum)
	}
	return parsed, nil
}

func parseShowCursorQuery(c *echo.Context) (bool, error) {
	value, ok := queryValue(c, showCursorParameter)
	if !ok {
		return false, nil
	}
	parsed, err := strconv.ParseBool(value)
	if err != nil {
		return false, fmt.Errorf("invalid query parameter %s: must be a boolean", showCursorParameter)
	}
	return parsed, nil
}

func parseCompressionQuery(c *echo.Context) (compression, error) {
	result := compression{
		format:  c.QueryParamOr(formatParameter, defaultScreenshotFormat),
		quality: defaultCompressionQuality,
		scale:   defaultScreenshotScale,
	}
	if value, ok := queryValue(c, qualityParameter); ok {
		quality, err := strconv.Atoi(value)
		if err != nil {
			return compression{}, fmt.Errorf("invalid query parameter %s: must be an integer", qualityParameter)
		}
		if quality < minimumCompressionQuality || quality > maximumCompressionQuality {
			return compression{}, fmt.Errorf("invalid query parameter %s: must be between %d and %d", qualityParameter, minimumCompressionQuality, maximumCompressionQuality)
		}
		result.quality = quality
	}
	if value, ok := queryValue(c, scaleParameter); ok {
		scale, err := strconv.ParseFloat(value, floatBitSize)
		if err != nil {
			return compression{}, fmt.Errorf("invalid query parameter %s: must be a number", scaleParameter)
		}
		if math.IsNaN(scale) || scale < minimumScreenshotScale || scale > maximumScreenshotScale {
			return compression{}, fmt.Errorf("invalid query parameter %s: must be between %.1f and %.1f", scaleParameter, minimumScreenshotScale, maximumScreenshotScale)
		}
		result.scale = scale
	}
	return result, nil
}

func parseScreenshotRequest(c *echo.Context) (*plugin.ScreenshotRequest, error) {
	showCursor, err := parseShowCursorQuery(c)
	if err != nil {
		return nil, err
	}
	return &plugin.ScreenshotRequest{ShowCursor: showCursor}, nil
}

func parseRegionScreenshotRequest(c *echo.Context) (*plugin.RegionScreenshotRequest, error) {
	x, err := parseRequiredIntQuery(c, regionXParameter, plugin.MinimumRegionCoordinate, plugin.MaximumRegionCoordinate)
	if err != nil {
		return nil, err
	}
	y, err := parseRequiredIntQuery(c, regionYParameter, plugin.MinimumRegionCoordinate, plugin.MaximumRegionCoordinate)
	if err != nil {
		return nil, err
	}
	width, err := parseRequiredIntQuery(c, regionWidthParameter, plugin.MinimumRegionDimension, plugin.MaximumRegionDimension)
	if err != nil {
		return nil, err
	}
	height, err := parseRequiredIntQuery(c, regionHeightParameter, plugin.MinimumRegionDimension, plugin.MaximumRegionDimension)
	if err != nil {
		return nil, err
	}
	showCursor, err := parseShowCursorQuery(c)
	if err != nil {
		return nil, err
	}
	return &plugin.RegionScreenshotRequest{
		Position:   plugin.Position{X: x, Y: y},
		Size:       plugin.Size{Width: width, Height: height},
		ShowCursor: showCursor,
	}, nil
}

func parseCompressedScreenshotRequest(c *echo.Context) (*plugin.CompressedScreenshotRequest, error) {
	showCursor, err := parseShowCursorQuery(c)
	if err != nil {
		return nil, err
	}
	options, err := parseCompressionQuery(c)
	if err != nil {
		return nil, err
	}
	return &plugin.CompressedScreenshotRequest{
		ShowCursor: showCursor,
		Format:     options.format,
		Quality:    options.quality,
		Scale:      options.scale,
	}, nil
}

func parseCompressedRegionScreenshotRequest(c *echo.Context) (*plugin.CompressedRegionScreenshotRequest, error) {
	region, err := parseRegionScreenshotRequest(c)
	if err != nil {
		return nil, err
	}
	options, err := parseCompressionQuery(c)
	if err != nil {
		return nil, err
	}
	return &plugin.CompressedRegionScreenshotRequest{
		Position:   region.Position,
		Size:       region.Size,
		ShowCursor: region.ShowCursor,
		Format:     options.format,
		Quality:    options.quality,
		Scale:      options.scale,
	}, nil
}

func screenshotHandler[Request any](parse func(*echo.Context) (*Request, error), fn func(*Request) (*plugin.ScreenshotResponse, error)) echo.HandlerFunc {
	return func(c *echo.Context) error {
		request, err := parse(c)
		if err != nil {
			return c.JSON(http.StatusBadRequest, errorBody(err.Error()))
		}
		response, err := fn(request)
		if err != nil {
			return c.JSON(http.StatusBadRequest, errorBody(err.Error()))
		}
		return c.JSON(http.StatusOK, response)
	}
}

// @Summary		Take a screenshot
// @Description	Take a screenshot of the entire screen
// @Tags			Computer use
// @Produce		json
// @Param			showCursor	query		bool	false	"Whether to show cursor in screenshot"
// @Success		200			{object}	plugin.ScreenshotResponse
// @Router			/computeruse/screenshot [get]
// @id				TakeScreenshot
func WrapScreenshotHandler(fn func(*plugin.ScreenshotRequest) (*plugin.ScreenshotResponse, error)) echo.HandlerFunc {
	return screenshotHandler(parseScreenshotRequest, fn)
}

// @Summary		Take a region screenshot
// @Description	Take a screenshot of a specific region of the screen
// @Tags			Computer use
// @Produce		json
// @Param			x			query		int		true	"X coordinate of the region"
// @Param			y			query		int		true	"Y coordinate of the region"
// @Param			width		query		int		true	"Width of the region"
// @Param			height		query		int		true	"Height of the region"
// @Param			showCursor	query		bool	false	"Whether to show cursor in screenshot"
// @Success		200			{object}	plugin.ScreenshotResponse
// @Router			/computeruse/screenshot/region [get]
// @id				TakeRegionScreenshot
func WrapRegionScreenshotHandler(fn func(*plugin.RegionScreenshotRequest) (*plugin.ScreenshotResponse, error)) echo.HandlerFunc {
	return screenshotHandler(parseRegionScreenshotRequest, fn)
}

// @Summary		Take a compressed screenshot
// @Description	Take a compressed screenshot of the entire screen
// @Tags			Computer use
// @Produce		json
// @Param			showCursor	query		bool	false	"Whether to show cursor in screenshot"
// @Param			format		query		string	false	"Image format (png or jpeg)"
// @Param			quality		query		int		false	"JPEG quality (1-100)"
// @Param			scale		query		float64	false	"Scale factor (0.1-1.0)"
// @Success		200			{object}	plugin.ScreenshotResponse
// @Router			/computeruse/screenshot/compressed [get]
// @id				TakeCompressedScreenshot
func WrapCompressedScreenshotHandler(fn func(*plugin.CompressedScreenshotRequest) (*plugin.ScreenshotResponse, error)) echo.HandlerFunc {
	return screenshotHandler(parseCompressedScreenshotRequest, fn)
}

// @Summary		Take a compressed region screenshot
// @Description	Take a compressed screenshot of a specific region of the screen
// @Tags			Computer use
// @Produce		json
// @Param			x			query		int		true	"X coordinate of the region"
// @Param			y			query		int		true	"Y coordinate of the region"
// @Param			width		query		int		true	"Width of the region"
// @Param			height		query		int		true	"Height of the region"
// @Param			showCursor	query		bool	false	"Whether to show cursor in screenshot"
// @Param			format		query		string	false	"Image format (png or jpeg)"
// @Param			quality		query		int		false	"JPEG quality (1-100)"
// @Param			scale		query		float64	false	"Scale factor (0.1-1.0)"
// @Success		200			{object}	plugin.ScreenshotResponse
// @Router			/computeruse/screenshot/region/compressed [get]
// @id				TakeCompressedRegionScreenshot
func WrapCompressedRegionScreenshotHandler(fn func(*plugin.CompressedRegionScreenshotRequest) (*plugin.ScreenshotResponse, error)) echo.HandlerFunc {
	return screenshotHandler(parseCompressedRegionScreenshotRequest, fn)
}
