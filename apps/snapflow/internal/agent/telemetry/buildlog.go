// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package telemetry

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const (
	maximumReferenceBytes = 512
	directoryMode         = 0o700
	buildLogRetention     = 7 * 24 * time.Hour
	buildLogPruneInterval = time.Hour
	buildLogDirectoryName = "build-logs"
	buildLogExtension     = ".log"

	cacheControlHeader        = "Cache-Control"
	cacheControlNoStore       = "no-store"
	contentTypeHeader         = "Content-Type"
	plainTextContentType      = "text/plain; charset=utf-8"
	contentTypeOptionsHeader  = "X-Content-Type-Options"
	contentTypeOptionsNoSniff = "nosniff"
	connectionHeader          = "Connection"
	connectionClose           = "close"
)

type BuildLogStore struct {
	root string
}

func NewBuildLogStore(runtimeDataDirectory string) (*BuildLogStore, error) {
	root := filepath.Join(strings.TrimSpace(runtimeDataDirectory), buildLogDirectoryName)
	if !filepath.IsAbs(root) {
		return nil, errors.New("build log directory must be absolute")
	}
	if err := os.MkdirAll(root, directoryMode); err != nil {
		return nil, fmt.Errorf("create build log directory: %w", err)
	}
	return &BuildLogStore{root: root}, nil
}

func (store *BuildLogStore) Path(reference string) (string, error) {
	trimmed := strings.TrimSpace(reference)
	if trimmed == "" || len(trimmed) > maximumReferenceBytes {
		return "", errors.New("build log reference is invalid")
	}
	digest := sha256.Sum256([]byte(trimmed))
	return filepath.Join(store.root, hex.EncodeToString(digest[:])+buildLogExtension), nil
}

func (store *BuildLogStore) Run(ctx context.Context) error {
	ticker := time.NewTicker(buildLogPruneInterval)
	defer ticker.Stop()
	for {
		if err := store.prune(time.Now()); err != nil {
			slog.WarnContext(ctx, "Could not delete expired build logs", "error", err)
		}
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
	}
}

func (store *BuildLogStore) prune(now time.Time) error {
	entries, err := os.ReadDir(store.root)
	if err != nil {
		return fmt.Errorf("list build logs: %w", err)
	}
	var failures []error
	for _, entry := range entries {
		info, err := entry.Info()
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			failures = append(failures, fmt.Errorf("inspect build log %s: %w", entry.Name(), err))
			continue
		}
		if !info.Mode().IsRegular() || now.Sub(info.ModTime()) < buildLogRetention {
			continue
		}
		if err := os.Remove(filepath.Join(store.root, entry.Name())); err != nil && !errors.Is(err, os.ErrNotExist) {
			failures = append(failures, fmt.Errorf("delete build log %s: %w", entry.Name(), err))
		}
	}
	return errors.Join(failures...)
}

func (store *BuildLogStore) BuildLogHandler(reference string) (http.Handler, error) {
	path, err := store.Path(reference)
	if err != nil {
		return nil, err
	}
	info, err := os.Stat(path)
	if err != nil {
		return nil, fmt.Errorf("open build log: %w", err)
	}
	if !info.Mode().IsRegular() {
		return nil, errors.New("build log is not a regular file")
	}
	return buildLogHandler{path: path}, nil
}

type buildLogHandler struct {
	path string
}

func (handler buildLogHandler) ServeHTTP(writer http.ResponseWriter, request *http.Request) {
	header := writer.Header()
	header.Set(cacheControlHeader, cacheControlNoStore)
	header.Set(contentTypeHeader, plainTextContentType)
	header.Set(contentTypeOptionsHeader, contentTypeOptionsNoSniff)
	header.Set(connectionHeader, connectionClose)
	if request.Method != http.MethodGet && request.Method != http.MethodHead {
		http.Error(writer, http.StatusText(http.StatusMethodNotAllowed), http.StatusMethodNotAllowed)
		return
	}
	file, err := os.Open(handler.path)
	if err != nil {
		slog.DebugContext(request.Context(), "Could not open build log", "error", err)
		http.Error(writer, http.StatusText(http.StatusNotFound), http.StatusNotFound)
		return
	}
	defer closeBuildLog(request.Context(), file)
	info, err := file.Stat()
	if err != nil {
		slog.DebugContext(request.Context(), "Could not inspect build log", "error", err)
		http.Error(writer, http.StatusText(http.StatusNotFound), http.StatusNotFound)
		return
	}
	http.ServeContent(writer, request, "", info.ModTime(), file)
}

func closeBuildLog(ctx context.Context, file *os.File) {
	if err := file.Close(); err != nil {
		slog.DebugContext(ctx, "Could not close build log", "error", err)
	}
}
