// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package updates

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/common-go/pkg/trustedpath"
	"github.com/snapflowio/tunnel-go/stallwatch"
)

const (
	maximumRedirects       = 10
	downloadDirectoryMode  = 0o700
	downloadsDirectoryName = "downloads"
	rateLimitHeader        = "X-RateLimit-Remaining"
)

type ClientConfig struct {
	StateRoot  string
	HTTPClient *http.Client
}

type Client struct {
	http      *http.Client
	downloads string
	trustRoot string
}

func NewClient(cfg ClientConfig) (*Client, error) {
	stateRoot := filepath.Clean(strings.TrimSpace(cfg.StateRoot))
	if !filepath.IsAbs(stateRoot) {
		return nil, errors.New("the Snapflow release state root must be an absolute path")
	}
	return &Client{
		http:      httpsClient(cfg.HTTPClient),
		downloads: filepath.Join(stateRoot, downloadsDirectoryName),
		trustRoot: filepath.Join(stateRoot, trustDirectoryName),
	}, nil
}

func (client *Client) Resolve(ctx context.Context, product Product, channel Channel) (ChannelRelease, error) {
	if _, err := ParseChannel(string(channel)); err != nil {
		return ChannelRelease{}, err
	}
	releases, err := client.listReleases(ctx)
	if err != nil {
		return ChannelRelease{}, err
	}
	selected, version, found := selectRelease(releases, channel)
	if !found {
		return ChannelRelease{}, fmt.Errorf("no published Snapflow release is on the %s channel", channel)
	}
	checksums, err := client.fetchReleaseFile(ctx, version, checksumsAssetName, maximumChecksumsBytes)
	if err != nil {
		return ChannelRelease{}, err
	}
	signature, err := client.fetchReleaseFile(ctx, version, signatureAssetName, maximumSignatureBytes)
	if err != nil {
		return ChannelRelease{}, err
	}
	if err := verifyChecksumsSignature(client.trustRoot, checksums, signature); err != nil {
		return ChannelRelease{}, fmt.Errorf("verify Snapflow %s: %w", version, err)
	}
	sums, err := parseChecksums(checksums)
	if err != nil {
		return ChannelRelease{}, fmt.Errorf("read the checksums of Snapflow %s: %w", version, err)
	}
	candidate := ChannelRelease{Channel: channel, Product: product, Architecture: runtime.GOARCH, Version: version}
	name := candidate.AssetName()
	signedDigest, signed := sums[name]
	if !signed {
		return ChannelRelease{}, fmt.Errorf("the signed checksums of Snapflow %s do not include %s", version, name)
	}
	length, published := selected.assetSize(name)
	if !published {
		return ChannelRelease{}, fmt.Errorf("release %s does not publish %s", version, name)
	}
	candidate.SHA256, candidate.Length = signedDigest, length
	if err := candidate.validate(); err != nil {
		return ChannelRelease{}, err
	}
	return candidate, nil
}

func (client *Client) LatestVersion(ctx context.Context, channel Channel) (string, error) {
	if _, err := ParseChannel(string(channel)); err != nil {
		return "", err
	}
	var probeErr error
	if channel == StableChannel {
		version, err := client.latestStableVersion(ctx)
		if err == nil {
			return version, nil
		}
		probeErr = err
	}
	releases, err := client.listReleases(ctx)
	if err != nil {
		return "", errors.Join(probeErr, err)
	}
	_, version, found := selectRelease(releases, channel)
	if !found {
		return "", fmt.Errorf("no published Snapflow release is on the %s channel", channel)
	}
	return version, nil
}

func (client *Client) latestStableVersion(ctx context.Context) (version string, resultErr error) {
	latestURL, err := latestReleaseURL()
	if err != nil {
		return "", fmt.Errorf("create the latest Snapflow release URL: %w", err)
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, latestURL, nil)
	if err != nil {
		return "", fmt.Errorf("create the latest Snapflow release request: %w", err)
	}
	probe := *client.http
	probe.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	response, err := probe.Do(request)
	if err != nil {
		return "", fmt.Errorf("probe the latest Snapflow release: %w", err)
	}
	defer func() { resultErr = errors.Join(resultErr, response.Body.Close()) }()
	location, err := response.Location()
	if err != nil {
		return "", fmt.Errorf("read the latest Snapflow release redirect (HTTP %d): %w", response.StatusCode, err)
	}
	return latestReleaseVersion(location)
}

func (client *Client) Download(ctx context.Context, selected ChannelRelease, received io.Writer) (Download, error) {
	if err := selected.validate(); err != nil {
		return Download{}, err
	}
	if selected.Architecture != runtime.GOARCH {
		return Download{}, fmt.Errorf("the %s release cannot run on %s", selected.Architecture, runtime.GOARCH)
	}
	if err := trustedpath.Create(client.downloads, downloadDirectoryMode); err != nil {
		return Download{}, fmt.Errorf("create Snapflow release download directory: %w", err)
	}
	lock, err := client.LockDownloads(selected.Product)
	if err != nil {
		return Download{}, err
	}
	path, err := client.fetchVerified(ctx, selected, received)
	if err != nil {
		return Download{}, errors.Join(err, lock.Close())
	}
	return Download{Path: path, lock: lock}, nil
}

func (client *Client) fetchVerified(ctx context.Context, selected ChannelRelease, received io.Writer) (string, error) {
	if err := requireAvailableStorage(client.downloads, uint64(selected.Length)+selected.Product.downloadHeadroom()); err != nil {
		return "", err
	}
	remoteURL, err := releaseAssetURL(selected.Version, selected.AssetName())
	if err != nil {
		return "", fmt.Errorf("create Snapflow release URL: %w", err)
	}
	return client.fetchAsset(ctx, remoteURL, selected, received)
}

func (client *Client) listReleases(ctx context.Context) (releases []githubRelease, resultErr error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, releaseListURL(), nil)
	if err != nil {
		return nil, fmt.Errorf("create the Snapflow release list request: %w", err)
	}
	request.Header.Set("Accept", githubJSONMediaType)
	request.Header.Set("X-GitHub-Api-Version", githubAPIVersion)
	response, err := client.http.Do(request)
	if err != nil {
		return nil, fmt.Errorf("list Snapflow releases: %w", err)
	}
	defer func() { resultErr = errors.Join(resultErr, response.Body.Close()) }()
	if response.StatusCode != http.StatusOK {
		if response.Header.Get(rateLimitHeader) == "0" {
			return nil, errors.New("list Snapflow releases: the GitHub API rate limit for this address is used up; the next check retries")
		}
		return nil, fmt.Errorf("list Snapflow releases: HTTP %d", response.StatusCode)
	}
	encoded, err := readLimited(response.Body, maximumReleaseListBytes)
	if err != nil {
		return nil, fmt.Errorf("read the Snapflow release list: %w", err)
	}
	if err := json.Unmarshal(encoded, &releases); err != nil {
		return nil, fmt.Errorf("decode the Snapflow release list: %w", err)
	}
	return releases, nil
}

func (client *Client) fetchReleaseFile(ctx context.Context, version, name string, limit int64) (content []byte, resultErr error) {
	remoteURL, err := releaseAssetURL(version, name)
	if err != nil {
		return nil, fmt.Errorf("create the %s URL: %w", name, err)
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, remoteURL, nil)
	if err != nil {
		return nil, fmt.Errorf("create the %s request: %w", name, err)
	}
	response, err := client.http.Do(request)
	if err != nil {
		return nil, fmt.Errorf("download %s of Snapflow %s: %w", name, version, err)
	}
	defer func() { resultErr = errors.Join(resultErr, response.Body.Close()) }()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("download %s of Snapflow %s: HTTP %d", name, version, response.StatusCode)
	}
	content, err = readLimited(response.Body, limit)
	if err != nil {
		return nil, fmt.Errorf("read %s of Snapflow %s: %w", name, version, err)
	}
	return content, nil
}

func (client *Client) fetchAsset(
	ctx context.Context, remoteURL string, selected ChannelRelease, received io.Writer,
) (filePath string, resultErr error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, remoteURL, nil)
	if err != nil {
		return "", fmt.Errorf("create Snapflow release request: %w", err)
	}
	response, err := client.http.Do(request)
	if err != nil {
		return "", fmt.Errorf("download Snapflow release: %w", err)
	}
	defer func() { resultErr = errors.Join(resultErr, response.Body.Close()) }()
	if response.StatusCode != http.StatusOK {
		return "", fmt.Errorf("download Snapflow release: HTTP %d", response.StatusCode)
	}
	if response.ContentLength > selected.Length {
		return "", errors.New("the Snapflow release response exceeds its published length")
	}
	file, err := os.CreateTemp(client.downloads, selected.Product.downloadPattern())
	if err != nil {
		return "", fmt.Errorf("create Snapflow release download: %w", err)
	}
	err = writeVerified(file, io.TeeReader(response.Body, received), selected.Length, selected.SHA256)
	if err = errors.Join(err, file.Close()); err != nil {
		return "", errors.Join(err, os.Remove(file.Name()))
	}
	return file.Name(), nil
}

func writeVerified(file *os.File, body io.Reader, length int64, expectedDigest string) error {
	verifier := digest.Digest(expectedDigest).Verifier()
	written, err := io.Copy(io.MultiWriter(file, verifier), io.LimitReader(body, length+1))
	if err != nil {
		return fmt.Errorf("write Snapflow release download: %w", err)
	}
	if written != length {
		return fmt.Errorf("the Snapflow release length %d does not match the published length %d", written, length)
	}
	if !verifier.Verified() {
		return errors.New("the Snapflow release digest does not match its signed checksum")
	}
	if err := file.Sync(); err != nil {
		return fmt.Errorf("sync Snapflow release download: %w", err)
	}
	return nil
}

func readLimited(body io.Reader, limit int64) ([]byte, error) {
	content, err := io.ReadAll(io.LimitReader(body, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(content)) > limit {
		return nil, fmt.Errorf("the response exceeds %d bytes", limit)
	}
	return content, nil
}

func httpsClient(configured *http.Client) *http.Client {
	client := &http.Client{}
	if configured != nil {
		*client = *configured
	}
	if client.Transport == nil {
		client.Transport = stallwatch.Transport(stallwatch.DefaultTransport())
	}
	configuredRedirects := client.CheckRedirect
	client.CheckRedirect = func(request *http.Request, via []*http.Request) error {
		if len(via) >= maximumRedirects {
			return errors.New("the Snapflow release download redirected too many times")
		}
		if request.URL.Scheme != "https" {
			return errors.New("the Snapflow release download redirect left HTTPS")
		}
		if configuredRedirects != nil {
			return configuredRedirects(request, via)
		}
		return nil
	}
	return client
}
