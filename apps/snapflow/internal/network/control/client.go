// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import (
	"context"
	"crypto/ed25519"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/snapflowio/common-go/pkg/useragent"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
)

const (
	SnapflowSourceHeader = "X-Snapflow-Source"
	MachineTokenType     = "DPoP"
	machineSource        = "machine"
	userAgentProduct     = "snapflow"
	defaultAPIBasePath   = "/api"
	schemeHTTP           = "http"
	schemeHTTPS          = "https"

	connectionPingInterval = 15 * time.Second
	connectionPingTimeout  = 10 * time.Second
)

type MachineIdentity struct {
	MachineID  string
	KeyID      string
	SigningKey ed25519.PrivateKey
}

func (identity MachineIdentity) validate() error {
	if strings.TrimSpace(identity.MachineID) == "" || strings.TrimSpace(identity.KeyID) == "" {
		return errors.New("machine ID and key ID are required")
	}
	if len(identity.SigningKey) != ed25519.PrivateKeySize {
		return errors.New("machine Ed25519 signing key is required")
	}
	return nil
}

type Client struct {
	*apiclient.ClientWithResponses
	proof *proofTransport
}

type Config struct {
	ServerURL string
	Version   string
	Identity  MachineIdentity
}

type Instrument func(http.RoundTripper) http.RoundTripper

func New(cfg Config, instrument Instrument) (*Client, error) {
	normalizedServerURL, err := normalizeServerURL(cfg.ServerURL)
	if err != nil {
		return nil, err
	}
	if err := cfg.Identity.validate(); err != nil {
		return nil, err
	}
	var transport http.RoundTripper = newTransport()
	if instrument != nil {
		transport = instrument(transport)
	}
	proof, err := newProofTransport(transport, cfg.Identity.SigningKey)
	if err != nil {
		return nil, err
	}
	api, err := newAPIClient(normalizedServerURL, cfg.Version, proof, setSourceHeader)
	if err != nil {
		return nil, err
	}
	return &Client{ClientWithResponses: api, proof: proof}, nil
}

func newAPIClient(
	serverURL string,
	version string,
	transport http.RoundTripper,
	editors ...apiclient.RequestEditorFn,
) (*apiclient.ClientWithResponses, error) {
	validated, err := apivalidation.NewTransport(transport, serverURL)
	if err != nil {
		return nil, fmt.Errorf("create control-plane API client: %w", err)
	}
	options := []apiclient.ClientOption{
		apiclient.WithHTTPClient(newHTTPClient(validated)),
		apiclient.WithRequestEditorFn(useragent.RequestEditor(userAgentProduct, version)),
	}
	for _, editor := range editors {
		options = append(options, apiclient.WithRequestEditorFn(editor))
	}
	api, err := apiclient.NewClientWithResponses(serverURL, options...)
	if err != nil {
		return nil, fmt.Errorf("create control-plane API client: %w", err)
	}
	return api, nil
}

func setSourceHeader(ctx context.Context, request *http.Request) error {
	request.Header.Set(SnapflowSourceHeader, machineSource)
	return ctx.Err()
}

func NewForIdentity(identity *state.Identity, instrument Instrument, version string) (*Client, error) {
	return New(Config{ServerURL: identity.APIURL, Version: version, Identity: MachineIdentity{
		MachineID: identity.MachineID, KeyID: identity.KeyID, SigningKey: identity.SigningKey,
	}}, instrument)
}

func newHTTPClient(transport http.RoundTripper) *http.Client {
	return &http.Client{Transport: transport, Timeout: LongPollTimeout}
}

func newTransport() *http.Transport {
	transport := &http.Transport{Proxy: http.ProxyFromEnvironment, ForceAttemptHTTP2: true}
	if base, ok := http.DefaultTransport.(*http.Transport); ok {
		transport = base.Clone()
	}
	transport.HTTP2 = &http.HTTP2Config{SendPingTimeout: connectionPingInterval, PingTimeout: connectionPingTimeout}
	return transport
}

func (client *Client) ActivateSession(token string) error {
	return client.proof.setSessionToken(token)
}

func (client *Client) ClearSession() {
	client.proof.clearSessionToken()
}

func normalizeServerURL(serverURL string) (string, error) {
	parsed, err := url.Parse(strings.TrimSpace(serverURL))
	if err != nil || (parsed.Scheme != schemeHTTP && parsed.Scheme != schemeHTTPS) || parsed.Host == "" || parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" {
		return "", errors.New("the Snapflow API URL must be an absolute HTTP(S) URL without credentials, query, or fragment")
	}
	parsed.Path = strings.TrimRight(parsed.Path, "/")
	parsed.RawPath = ""
	if parsed.Path == "" {
		parsed.Path = defaultAPIBasePath
	}
	return parsed.String(), nil
}
