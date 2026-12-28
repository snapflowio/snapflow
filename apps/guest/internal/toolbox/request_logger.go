// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package toolbox

import (
	"log/slog"

	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"
)

const (
	requestLogMessage      = "Request"
	requestErrorLogMessage = "Request failed"
)

func requestLogger() echo.MiddlewareFunc {
	return middleware.RequestLoggerWithConfig(middleware.RequestLoggerConfig{
		LogLatency:       true,
		LogRemoteIP:      true,
		LogHost:          true,
		LogMethod:        true,
		LogURI:           true,
		LogRequestID:     true,
		LogUserAgent:     true,
		LogStatus:        true,
		LogContentLength: true,
		LogResponseSize:  true,
		HandleError:      true,
		LogValuesFunc: func(c *echo.Context, values middleware.RequestLoggerValues) error {
			attributes := []slog.Attr{
				slog.String("method", values.Method),
				slog.String("uri", values.URI),
				slog.Int("status", values.Status),
				slog.Duration("latency", values.Latency),
				slog.String("host", values.Host),
				slog.String("bytes_in", values.ContentLength),
				slog.Int64("bytes_out", values.ResponseSize),
				slog.String("user_agent", values.UserAgent),
				slog.String("remote_ip", values.RemoteIP),
				slog.String("request_id", values.RequestID),
			}
			if values.Error == nil {
				c.Logger().LogAttrs(c.Request().Context(), slog.LevelDebug, requestLogMessage, attributes...)
				return nil
			}
			attributes = append(attributes, slog.String("error", values.Error.Error()))
			c.Logger().LogAttrs(c.Request().Context(), slog.LevelWarn, requestErrorLogMessage, attributes...)
			return nil
		},
	})
}
