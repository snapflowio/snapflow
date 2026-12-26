// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"fmt"
	"net/http"

	"github.com/klauspost/compress/gzhttp"
	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/edge/internal/web"
)

func uncompressedContentTypes() []string {
	return []string{
		"text/event-stream",
		"video/mp4", "video/webm", "video/ogg", "video/quicktime", "video/x-matroska", "video/x-msvideo",
		"video/mpeg", "video/mp2t", "video/3gpp", "video/x-m4v", "video/x-flv",
		"audio/mpeg", "audio/mp4", "audio/aac", "audio/ogg", "audio/opus", "audio/webm", "audio/wav",
		"audio/x-wav", "audio/flac", "audio/x-m4a",
		"image/jpeg", "image/png", "image/gif", "image/webp", "image/avif",
		"application/pdf", "application/octet-stream", "application/zip", "application/gzip",
		"application/x-gzip", "application/zstd", "application/x-7z-compressed", "application/x-rar-compressed",
		"application/x-bzip2", "application/x-xz", "application/x-tar",
	}
}

type responseCompression func(http.Handler) http.HandlerFunc

func newResponseCompression() (responseCompression, error) {
	wrap, err := gzhttp.NewWrapper(gzhttp.ExceptContentTypes(uncompressedContentTypes()))
	if err != nil {
		return nil, fmt.Errorf("configure response compression: %w", err)
	}
	return wrap, nil
}

func (compress responseCompression) serve(
	upstream http.Handler,
	writer http.ResponseWriter,
	request *http.Request,
	route routes.HTTP,
) {
	if route.Policy.Streaming || web.IsUpgrade(request) {
		upstream.ServeHTTP(writer, request)
		return
	}
	compress(upstream).ServeHTTP(writer, request)
}
