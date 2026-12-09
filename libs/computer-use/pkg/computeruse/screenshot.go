// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package computeruse

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	"image/png"

	"github.com/go-vgo/robotgo"
	"github.com/snapflowio/computer-use/plugin"
	xdraw "golang.org/x/image/draw"
)

const (
	cursorArmLength        = 20
	cursorOutline          = 1
	cursorCenterSize       = 2
	cursorOpaque           = 255
	screenshotFormatPNG    = "png"
	screenshotFormatJPEG   = "jpeg"
	screenshotFullScale    = 1.0
	minimumScaledDimension = 1
)

var (
	errInvalidScreenshotRegion = fmt.Errorf(
		"invalid screenshot region: coordinates must be between %d and %d and width and height between %d and %d",
		plugin.MinimumRegionCoordinate, plugin.MaximumRegionCoordinate, plugin.MinimumRegionDimension, plugin.MaximumRegionDimension,
	)
	errScreenshotRegionTooLarge = errors.New("invalid screenshot region: width and height must not exceed the screen size")
)

type screenshotEncoding struct {
	format  string
	quality int
	scale   float64
}

func uncompressedScreenshot() screenshotEncoding {
	return screenshotEncoding{format: screenshotFormatPNG, scale: screenshotFullScale}
}

func (u *ComputerUse) TakeScreenshot(req *plugin.ScreenshotRequest) (*plugin.ScreenshotResponse, error) {
	return u.takeScreenshot(nil, req.ShowCursor, uncompressedScreenshot())
}

func (u *ComputerUse) TakeRegionScreenshot(req *plugin.RegionScreenshotRequest) (*plugin.ScreenshotResponse, error) {
	region, err := screenshotRegion(req.Position, req.Size)
	if err != nil {
		return nil, err
	}
	return u.takeScreenshot(&region, req.ShowCursor, uncompressedScreenshot())
}

func (u *ComputerUse) TakeCompressedScreenshot(req *plugin.CompressedScreenshotRequest) (*plugin.ScreenshotResponse, error) {
	return u.takeScreenshot(nil, req.ShowCursor, screenshotEncoding{format: req.Format, quality: req.Quality, scale: req.Scale})
}

func (u *ComputerUse) TakeCompressedRegionScreenshot(req *plugin.CompressedRegionScreenshotRequest) (*plugin.ScreenshotResponse, error) {
	region, err := screenshotRegion(req.Position, req.Size)
	if err != nil {
		return nil, err
	}
	return u.takeScreenshot(&region, req.ShowCursor, screenshotEncoding{format: req.Format, quality: req.Quality, scale: req.Scale})
}

func screenshotRegion(position plugin.Position, size plugin.Size) (image.Rectangle, error) {
	if !withinRange(position.X, plugin.MinimumRegionCoordinate, plugin.MaximumRegionCoordinate) ||
		!withinRange(position.Y, plugin.MinimumRegionCoordinate, plugin.MaximumRegionCoordinate) ||
		!withinRange(size.Width, plugin.MinimumRegionDimension, plugin.MaximumRegionDimension) ||
		!withinRange(size.Height, plugin.MinimumRegionDimension, plugin.MaximumRegionDimension) {
		return image.Rectangle{}, errInvalidScreenshotRegion
	}
	return image.Rect(position.X, position.Y, position.X+size.Width, position.Y+size.Height), nil
}

func withinRange(value, minimum, maximum int) bool {
	return value >= minimum && value <= maximum
}

func (u *ComputerUse) takeScreenshot(region *image.Rectangle, showCursor bool, encoding screenshotEncoding) (*plugin.ScreenshotResponse, error) {
	img, err := captureScreen(region)
	if err != nil {
		return nil, fmt.Errorf("capture screen: %w", err)
	}
	response := &plugin.ScreenshotResponse{}
	if showCursor {
		cursor := u.cursorLocation()
		if cursor.In(img.Bounds()) {
			drawCursor(img, cursor)
		}
		var origin image.Point
		if region != nil {
			origin = region.Min
		}
		response.CursorPosition = &plugin.Position{
			X: origin.X + int(float64(cursor.X-origin.X)*encoding.scale),
			Y: origin.Y + int(float64(cursor.Y-origin.Y)*encoding.scale),
		}
	}
	encoded, err := encodeScreenshot(img, encoding)
	if err != nil {
		return nil, err
	}
	response.Screenshot = base64.StdEncoding.EncodeToString(encoded)
	response.SizeBytes = len(encoded)
	return response, nil
}

func encodeScreenshot(img *image.RGBA, encoding screenshotEncoding) ([]byte, error) {
	scaled := scaleImage(img, encoding.scale)
	var buffer bytes.Buffer
	var err error
	switch encoding.format {
	case screenshotFormatPNG:
		err = png.Encode(&buffer, scaled)
	case screenshotFormatJPEG:
		err = jpeg.Encode(&buffer, scaled, &jpeg.Options{Quality: encoding.quality})
	default:
		return nil, fmt.Errorf("unsupported screenshot format %q: expected %s or %s", encoding.format, screenshotFormatPNG, screenshotFormatJPEG)
	}
	if err != nil {
		return nil, fmt.Errorf("encode screenshot: %w", err)
	}
	return buffer.Bytes(), nil
}

func scaleImage(img *image.RGBA, scale float64) image.Image {
	if scale == screenshotFullScale {
		return img
	}
	bounds := img.Bounds()
	width := max(int(float64(bounds.Dx())*scale), minimumScaledDimension)
	height := max(int(float64(bounds.Dy())*scale), minimumScaledDimension)
	scaled := image.NewRGBA(image.Rect(0, 0, width, height))
	xdraw.NearestNeighbor.Scale(scaled, scaled.Bounds(), img, bounds, xdraw.Src, nil)
	return scaled
}

func cursorColors() (outline, line, center color.RGBA) {
	return color.RGBA{R: cursorOpaque, G: cursorOpaque, B: cursorOpaque, A: cursorOpaque},
		color.RGBA{A: cursorOpaque},
		color.RGBA{R: cursorOpaque, A: cursorOpaque}
}

func drawCursor(img *image.RGBA, cursor image.Point) {
	outline, line, center := cursorColors()
	fillCross(img, cursor, cursorOutline, outline)
	fillCross(img, cursor, 0, line)
	fillSquare(img, image.Rect(cursor.X-cursorCenterSize, cursor.Y-cursorCenterSize, cursor.X+cursorCenterSize+1, cursor.Y+cursorCenterSize+1), center)
}

func fillCross(img *image.RGBA, cursor image.Point, thickness int, fill color.RGBA) {
	fillSquare(img, image.Rect(cursor.X-cursorArmLength, cursor.Y-thickness, cursor.X+cursorArmLength+1, cursor.Y+thickness+1), fill)
	fillSquare(img, image.Rect(cursor.X-thickness, cursor.Y-cursorArmLength, cursor.X+thickness+1, cursor.Y+cursorArmLength+1), fill)
}

func fillSquare(img *image.RGBA, area image.Rectangle, fill color.RGBA) {
	draw.Draw(img, area.Intersect(img.Bounds()), image.NewUniform(fill), image.Point{}, draw.Src)
}

func (u *ComputerUse) cursorLocation() image.Point {
	u.input.Lock()
	defer u.input.Unlock()
	return image.Pt(robotgo.Location())
}
