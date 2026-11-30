// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package telemetry

import (
	"bufio"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const (
	maximumReferenceBytes = 512
	maximumRequestBytes   = 64 << 10
	connectionTimeout     = 30 * time.Second
	directoryMode         = 0o700
	buildLogRetention     = 7 * 24 * time.Hour
	buildLogPruneInterval = time.Hour
	buildLogDirectoryName = "build-logs"
	buildLogExtension     = ".log"

	httpProtocolMajor         = 1
	httpProtocolMinor         = 1
	cacheControlHeader        = "Cache-Control"
	cacheControlNoStore       = "no-store"
	contentTypeHeader         = "Content-Type"
	plainTextContentType      = "text/plain; charset=utf-8"
	contentTypeOptionsHeader  = "X-Content-Type-Options"
	contentTypeOptionsNoSniff = "nosniff"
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

func (store *BuildLogStore) DialBuildLog(
	ctx context.Context,
	reference string,
) (net.Conn, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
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
	client, server := net.Pipe()
	go serveConnection(server, path, info.Size())
	return client, nil
}

func serveConnection(connection net.Conn, path string, size int64) {
	if err := errors.Join(serveBuildLog(connection, path, size), closeConnection(connection)); err != nil {
		slog.Debug("Build log connection ended with an error", "error", err)
	}
}

func serveBuildLog(connection net.Conn, path string, size int64) (resultErr error) {
	if err := connection.SetDeadline(time.Now().Add(connectionTimeout)); err != nil {
		return fmt.Errorf("set build log connection deadline: %w", err)
	}
	method, status := readBuildLogRequest(connection)
	if status != http.StatusOK {
		return writeErrorResponse(connection, status)
	}
	file, err := os.Open(path)
	if err != nil {
		return errors.Join(fmt.Errorf("open build log: %w", err), writeErrorResponse(connection, http.StatusNotFound))
	}
	defer func() {
		if err := file.Close(); err != nil {
			resultErr = errors.Join(resultErr, fmt.Errorf("close build log: %w", err))
		}
	}()
	body := io.NopCloser(io.LimitReader(file, size))
	if method == http.MethodHead {
		body = http.NoBody
	}
	return writeResponse(connection, http.StatusOK, body, size)
}

func readBuildLogRequest(connection net.Conn) (string, int) {
	request, err := http.ReadRequest(
		bufio.NewReader(io.LimitReader(connection, maximumRequestBytes)),
	)
	if err != nil {
		return "", http.StatusBadRequest
	}
	if request.Body != nil {
		if err := request.Body.Close(); err != nil {
			return "", http.StatusBadRequest
		}
	}
	if request.Method != http.MethodGet && request.Method != http.MethodHead {
		return "", http.StatusMethodNotAllowed
	}
	return request.Method, http.StatusOK
}

func closeConnection(connection net.Conn) error {
	if err := connection.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		return fmt.Errorf("close build log connection: %w", err)
	}
	return nil
}

func writeErrorResponse(connection net.Conn, status int) error {
	body := http.StatusText(status) + "\n"
	return writeResponse(connection, status, io.NopCloser(strings.NewReader(body)), int64(len(body)))
}

func writeResponse(connection net.Conn, status int, body io.ReadCloser, size int64) error {
	response := http.Response{
		StatusCode:    status,
		Status:        http.StatusText(status),
		ProtoMajor:    httpProtocolMajor,
		ProtoMinor:    httpProtocolMinor,
		ContentLength: size,
		Body:          body,
		Close:         true,
		Header: http.Header{
			cacheControlHeader:       {cacheControlNoStore},
			contentTypeHeader:        {plainTextContentType},
			contentTypeOptionsHeader: {contentTypeOptionsNoSniff},
		},
	}
	if err := response.Write(connection); err != nil {
		return fmt.Errorf("write build log response: %w", err)
	}
	return nil
}
