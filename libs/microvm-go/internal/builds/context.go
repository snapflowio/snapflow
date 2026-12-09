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

package builds

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"github.com/docker/go-units"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fileio"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/tunnel-go/reconnect"
	"github.com/snapflowio/tunnel-go/stallwatch"
)

const (
	bytesPerMiB             int64 = 1024 * 1024
	maxContextRedirects           = 3
	contextParentDirMode          = 0o755
	gzipMagic                     = "\x1f\x8b"
	dockerfileName                = "Dockerfile"
	archiveRootEntry              = "."
	operationPrepareContext       = "prepare build context"
)

func invalidContextf(format string, args ...any) error {
	return microvm.Errorf(microvm.CodeInvalidBuildContext, operationPrepareContext, format, args...)
}

func contextEntryError(err error) error {
	if errors.Is(err, microvm.ErrInvalidBuildContext) {
		return err
	}
	var pathErr *fs.PathError
	if !errors.As(err, &pathErr) {
		return err
	}
	var errno syscall.Errno
	if errors.As(pathErr.Err, &errno) && !archiveShapedErrno(errno) {
		return err
	}
	return &microvm.Error{Code: microvm.CodeInvalidBuildContext, Op: operationPrepareContext, Err: err}
}

func archiveShapedErrno(errno syscall.Errno) bool {
	switch errno {
	case syscall.ELOOP, syscall.ENOTDIR, syscall.EEXIST, syscall.EISDIR:
		return true
	default:
		return false
	}
}

func PrepareContext(
	ctx context.Context,
	root string,
	request microvm.BuildRequest,
	config Config,
) error {
	config = config.Normalize()
	if err := os.MkdirAll(root, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create build context: %w", err)
	}
	if err := os.Chmod(root, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("secure build context: %w", err)
	}
	for _, archive := range request.Contexts {
		if err := downloadAndExtractContext(ctx, root, archive, config); err != nil {
			return err
		}
	}
	if len(request.Contexts) > 0 && strings.TrimSpace(request.Dockerfile) == "" {
		return nil
	}
	return writeDockerfile(root, request.Dockerfile)
}

func writeDockerfile(root, dockerfile string) (returnErr error) {
	contextRoot, err := os.OpenRoot(root)
	if err != nil {
		return fmt.Errorf("open build context root: %w", err)
	}
	defer func() {
		if closeErr := contextRoot.Close(); closeErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("close build context root: %w", closeErr))
		}
	}()
	if err := contextRoot.Remove(dockerfileName); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("replace the context Dockerfile: %w", err)
	}
	if err := contextRoot.WriteFile(dockerfileName, []byte(dockerfile), fileio.SharedFile); err != nil {
		return fmt.Errorf("write Dockerfile: %w", err)
	}
	return nil
}

func downloadAndExtractContext(
	ctx context.Context,
	root string,
	archive microvm.BuildContextArchive,
	config Config,
) error {
	expectedHash, err := buildContextSHA256(archive.Hash)
	if err != nil {
		return err
	}
	target, err := config.Transfers.Parse(archive.DownloadURL)
	if err != nil {
		return fmt.Errorf("build context URL: %w", err)
	}
	archivePath, err := transfer.Retry(ctx, func() (string, error) {
		return downloadContextArchive(ctx, target, filepath.Dir(root), expectedHash, config)
	})
	if err != nil {
		return fmt.Errorf("download build context %s: %w", archive.Hash, err)
	}
	defer os.Remove(archivePath)
	return extractTarArchive(archivePath, root, config.WorkspaceGiB*units.GiB, config.MaxContextEntries)
}

func downloadContextArchive(ctx context.Context, target *url.URL, directory, expectedHash string, config Config) (_ string, returnErr error) {
	response, err := fetchContextArchive(ctx, target, config.Transfers)
	if err != nil {
		return "", err
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(response.Body, "build context response"))
	}()
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return "", transfer.ClassifyStatus(response, fmt.Errorf("object store returned %s", response.Status))
	}
	maxArchiveBytes := config.MaxContextArchiveMiB * bytesPerMiB
	if response.ContentLength > maxArchiveBytes {
		return "", reconnect.Permanent(fmt.Errorf("build context archive exceeds %d MiB limit", config.MaxContextArchiveMiB))
	}
	archivePath, actualHash, err := storeContextArchive(response.Body, directory, maxArchiveBytes, config.MaxContextArchiveMiB)
	if err != nil {
		return "", err
	}
	if actualHash != expectedHash {
		mismatch := fmt.Errorf("build context checksum mismatch: expected %s got %s", expectedHash, actualHash)
		return "", reconnect.Permanent(errors.Join(mismatch, os.Remove(archivePath)))
	}
	return archivePath, nil
}

func fetchContextArchive(ctx context.Context, target *url.URL, transfers transfer.Policy) (*http.Response, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), nil)
	if err != nil {
		return nil, reconnect.Permanent(fmt.Errorf("create build context request: %w", err))
	}
	client := &http.Client{
		Transport:     buildContextTransport(target, transfers),
		CheckRedirect: sameOriginRedirect,
	}
	return client.Do(request)
}

func sameOriginRedirect(next *http.Request, via []*http.Request) error {
	if len(via) >= maxContextRedirects {
		return errors.New("too many build context redirects")
	}
	previous := via[len(via)-1].URL
	if !strings.EqualFold(next.URL.Scheme, previous.Scheme) || !strings.EqualFold(next.URL.Host, previous.Host) {
		return errors.New("build context redirect changed origin")
	}
	return nil
}

func storeContextArchive(body io.Reader, directory string, maxArchiveBytes, maxArchiveMiB int64) (string, string, error) {
	temp, err := os.CreateTemp(directory, ".snapflow-build-context-*.tar")
	if err != nil {
		return "", "", fmt.Errorf("create build context temp file: %w", err)
	}
	hasher := sha256.New()
	written, copyErr := io.Copy(io.MultiWriter(temp, hasher), io.LimitReader(body, maxArchiveBytes+1))
	closeErr := temp.Close()
	var storeErr error
	switch {
	case copyErr != nil:
		storeErr = errors.Join(fmt.Errorf("write build context archive: %w", copyErr), closeErr)
	case written > maxArchiveBytes:
		storeErr = reconnect.Permanent(errors.Join(fmt.Errorf("build context archive exceeds %d MiB limit", maxArchiveMiB), closeErr))
	case closeErr != nil:
		storeErr = fmt.Errorf("close build context archive: %w", closeErr)
	}
	if storeErr != nil {
		return "", "", errors.Join(storeErr, os.Remove(temp.Name()))
	}
	return temp.Name(), hex.EncodeToString(hasher.Sum(nil)), nil
}

func buildContextTransport(target *url.URL, transfers transfer.Policy) http.RoundTripper {
	dialContext := dialPublicContext
	if transfers.Trusts(target) {
		dialContext = stallwatch.Dialer().DialContext
	}
	return stallwatch.Transport(&http.Transport{DialContext: dialContext, DisableKeepAlives: true})
}

func buildContextSHA256(value string) (string, error) {
	normalized := strings.TrimPrefix(strings.TrimSpace(strings.ToLower(value)), "sha256:")
	if len(normalized) != sha256.Size*2 {
		return "", errors.New("build context hash must be a SHA-256 digest")
	}
	decoded, err := hex.DecodeString(normalized)
	if err != nil || len(decoded) != sha256.Size {
		return "", errors.New("build context hash must be a SHA-256 digest")
	}
	return normalized, nil
}

func dialPublicContext(ctx context.Context, network, address string) (net.Conn, error) {
	host, port, err := net.SplitHostPort(address)
	if err != nil {
		return nil, fmt.Errorf("parse build context address: %w", err)
	}
	addresses, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
	if err != nil {
		return nil, fmt.Errorf("resolve build context host: %w", err)
	}
	dialer := stallwatch.Dialer()
	for _, candidate := range addresses {
		if !nftrules.PublicAddress(candidate) {
			continue
		}
		connection, dialErr := dialer.DialContext(ctx, network, net.JoinHostPort(candidate.String(), port))
		if dialErr == nil {
			return connection, nil
		}
		err = errors.Join(err, dialErr)
	}
	if err == nil {
		err = fmt.Errorf("host resolved only to non-public addresses")
	}
	return nil, fmt.Errorf("dial build context host: %w", err)
}
