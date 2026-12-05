// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package release

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/microvm-go/stallwatch"
)

const (
	CloudHypervisorVersion = "v55.0"
	KernelVersion          = "ch-6.12.8-kernel-3.0-202605291"
	maximumDownloadBytes   = 64 * 1024 * 1024
	maximumRedirects       = 5

	cloudHypervisorReleases = "https://github.com/cloud-hypervisor/cloud-hypervisor/releases/download"
	kernelReleases          = "https://github.com/kernel/linux/releases/download"
	releaseURLSeparator     = "/"
)

type upstreamAsset struct {
	URL    string
	SHA256 string
}

type platformAssets struct {
	CloudHypervisor upstreamAsset
	Kernel          upstreamAsset
}

type FetchedAssets struct {
	CloudHypervisor string
	Kernel          string
}

func supportedPlatforms() map[string]platformAssets {
	return map[string]platformAssets{
		"amd64": {
			CloudHypervisor: upstreamAsset{
				URL:    releaseURL(cloudHypervisorReleases, CloudHypervisorVersion, "cloud-hypervisor-static"),
				SHA256: "ce7133bf535ed5a4e2a63ea1f26025445a5b1241f73ddfb81ff2fbcb2e803a59",
			},
			Kernel: upstreamAsset{
				URL:    releaseURL(kernelReleases, KernelVersion, "vmlinux-x86_64"),
				SHA256: "95589ae328b6e52fffd6a6e2bf98ed6702d6327bcb2f59bfa7bd87bb9dab825e",
			},
		},
		"arm64": {
			CloudHypervisor: upstreamAsset{
				URL:    releaseURL(cloudHypervisorReleases, CloudHypervisorVersion, "cloud-hypervisor-static-aarch64"),
				SHA256: "446de7552dacc83bc86d1137e7ffa7c2d204cdda4850eac4f2d2666d63c0f697",
			},
			Kernel: upstreamAsset{
				URL:    releaseURL(kernelReleases, KernelVersion, "Image-arm64"),
				SHA256: "12d676bf3726bcc3a2c213de0712b1ab56fd5833848e875a5edf9c0de542aed7",
			},
		},
	}
}

func releaseURL(base, version, file string) string {
	return base + releaseURLSeparator + version + releaseURLSeparator + file
}

func FetchAssets(ctx context.Context, architecture, outputRoot string) (FetchedAssets, error) {
	assets, exists := supportedPlatforms()[strings.TrimSpace(architecture)]
	if !exists {
		return FetchedAssets{}, fmt.Errorf("unsupported Snapflow release architecture %q", architecture)
	}
	output := strings.TrimSpace(outputRoot)
	if output == "" {
		return FetchedAssets{}, errors.New("release asset output directory is required")
	}
	root, err := filepath.Abs(filepath.Clean(output))
	if err != nil {
		return FetchedAssets{}, fmt.Errorf("resolve release asset output directory: %w", err)
	}
	if err := os.MkdirAll(root, releaseDirectoryMode); err != nil {
		return FetchedAssets{}, fmt.Errorf("create release asset directory: %w", err)
	}
	client := &http.Client{
		Transport: stallwatch.Transport(stallwatch.DefaultTransport()),
		CheckRedirect: func(request *http.Request, via []*http.Request) error {
			if len(via) >= maximumRedirects {
				return errors.New("too many upstream release redirects")
			}
			return validateUpstreamURL(request.URL)
		},
	}
	cloudHypervisor, err := downloadAsset(ctx, client, assets.CloudHypervisor)
	if err != nil {
		return FetchedAssets{}, fmt.Errorf("fetch Cloud Hypervisor release: %w", err)
	}
	kernel, err := downloadAsset(ctx, client, assets.Kernel)
	if err != nil {
		return FetchedAssets{}, fmt.Errorf("fetch guest kernel release: %w", err)
	}
	paths := FetchedAssets{
		CloudHypervisor: filepath.Join(root, "cloud-hypervisor"),
		Kernel:          filepath.Join(root, "kernel"),
	}
	for _, file := range []struct {
		path string
		data []byte
		mode os.FileMode
	}{
		{path: paths.CloudHypervisor, data: cloudHypervisor, mode: executableFileMode},
		{path: paths.Kernel, data: kernel, mode: readOnlyFileMode},
	} {
		if err := atomicfile.WriteFile(file.path, file.data, file.mode); err != nil {
			return FetchedAssets{}, err
		}
	}
	return paths, nil
}

func downloadAsset(ctx context.Context, client *http.Client, asset upstreamAsset) (result []byte, resultErr error) {
	parsed, err := url.Parse(asset.URL)
	if err != nil || validateUpstreamURL(parsed) != nil {
		return nil, errors.New("upstream release URL is invalid")
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, parsed.String(), nil)
	if err != nil {
		return nil, fmt.Errorf("create upstream release request: %w", err)
	}
	response, err := client.Do(request)
	if err != nil {
		return nil, err
	}
	defer func() {
		if closeErr := response.Body.Close(); closeErr != nil {
			resultErr = errors.Join(resultErr, closeErr)
		}
	}()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("upstream release returned HTTP %d", response.StatusCode)
	}
	if response.ContentLength > maximumDownloadBytes {
		return nil, errors.New("upstream release exceeds download limit")
	}
	result, err = io.ReadAll(io.LimitReader(response.Body, maximumDownloadBytes+1))
	if err != nil {
		return nil, err
	}
	if len(result) == 0 || len(result) > maximumDownloadBytes {
		return nil, errors.New("upstream release has an invalid size")
	}
	if assetDigest(result) != asset.SHA256 {
		return nil, errors.New("upstream release digest does not match the pinned identity")
	}
	return result, nil
}

func validateUpstreamURL(value *url.URL) error {
	if value == nil || value.Scheme != "https" || value.User != nil {
		return errors.New("upstream release URL must use HTTPS without credentials")
	}
	host := strings.ToLower(value.Hostname())
	if host != "github.com" && !strings.HasSuffix(host, ".githubusercontent.com") {
		return fmt.Errorf("untrusted upstream release host %q", host)
	}
	return nil
}

func assetDigest(contents []byte) string {
	hash := sha256.Sum256(contents)
	return hex.EncodeToString(hash[:])
}
