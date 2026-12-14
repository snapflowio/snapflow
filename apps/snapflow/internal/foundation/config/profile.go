// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package config

import (
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
)

const (
	DevelopmentInstallationRoot = "/opt/snapflow-development"
	productionInstallationRoot  = "/opt/snapflow"

	DevelopmentReleaseStateRoot = "/var/lib/snapflow/releases-development"
	productionReleaseStateRoot  = "/var/lib/snapflow/releases"

	DevelopmentRuntimeRoot = "/run/snapflow-development"
	productionRuntimeRoot  = "/run/snapflow"

	developmentGuestRegistryOrigin      = "http://registry:5000"
	developmentSnapshotRegistryHostname = "localhost"
	DevelopmentGuestRepository          = "registry:5000/snapflowio/snapflow/platform"
	ProductionAPIOrigin                 = "https://snapflow.io"
	productionGuestRegistryOrigin       = "https://ghcr.io"
	DevelopmentResetConfirmation        = "remove-development-runtime"

	developmentDashboardRoot = "http://127.0.0.1:3000/dashboard"
	dashboardMachinesPath    = "/machines"

	developmentAPIURL = "http://127.0.0.1:3001/api"
	apiBasePath       = "/api"

	productionDashboardRoot = ProductionAPIOrigin + "/dashboard"
	productionCommandLink   = "/usr/local/bin/snapflow"
)

func (profile Profile) ValidateGuestRegistry(policyURL, immutableReference string) error {
	registry, err := url.Parse(strings.TrimSpace(policyURL))
	if err != nil || registry.Host == "" || registry.Path != "" || registry.User != nil ||
		registry.RawQuery != "" || registry.Fragment != "" {
		return errors.New("guest registry policy must be an absolute origin without a path, credentials, query, or fragment")
	}
	referenceHost, err := release.ImmutableReferenceHost(immutableReference)
	if err != nil {
		return fmt.Errorf("guest release must be an immutable SHA-256 digest reference: %w", err)
	}
	if !strings.EqualFold(referenceHost, registry.Host) {
		return errors.New("signed guest release and control policy registry origins differ")
	}
	if profile.Name == deployment.Development {
		if registry.Scheme != "http" || registry.Host != "registry:5000" {
			return errors.New("development profile requires the local registry origin")
		}
		return nil
	}
	if profile.Name != deployment.Production {
		return fmt.Errorf("unsupported Snapflow profile %q", profile.Name)
	}
	if registry.Scheme != "https" {
		return errors.New("production guest registries must use HTTPS")
	}
	return nil
}

func (profile Profile) ValidateAPIURL(value string) error {
	parsed, err := url.Parse(strings.TrimSpace(value))
	if err != nil || parsed.Host == "" || parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" {
		return errors.New("control-plane API URL must be an absolute URL without credentials, query, or fragment")
	}
	switch profile.Name {
	case deployment.Development:
		if parsed.Scheme != "http" || !loopbackHost(parsed.Hostname()) {
			return errors.New("development control-plane API must use HTTP on a loopback host")
		}
	case deployment.Production:
		if !sameOrigin(parsed, ProductionAPIOrigin) {
			return errors.New("production profile requires the Snapflow production API origin")
		}
	default:
		return fmt.Errorf("unsupported Snapflow profile %q", profile.Name)
	}
	return nil
}

func sameOrigin(candidate *url.URL, expected string) bool {
	origin, err := url.Parse(expected)
	return err == nil && candidate.Scheme == "https" &&
		strings.EqualFold(candidate.Host, origin.Host)
}

func loopbackHost(host string) bool {
	if strings.EqualFold(strings.TrimSpace(host), "localhost") {
		return true
	}
	address := net.ParseIP(strings.TrimSpace(host))
	return address != nil && address.IsLoopback()
}

type Profile struct {
	Name                        deployment.Profile
	Channel                     updates.Channel
	InstallationRoot            string
	ReleaseStateRoot            string
	RuntimeRoot                 string
	CommandLink                 string
	GuestRegistryOrigin         string
	DashboardRoot               string
	DashboardURL                string
	APIURL                      string
	TrustedObjectStorageOrigins []string
	TrustedRegistryHosts        []string
	ProductionSecurity          bool
}

func ParseProfile(value string) (deployment.Profile, error) {
	profile, err := deployment.ParseProfile(value)
	if err != nil {
		return "", fmt.Errorf("machine %w", err)
	}
	return profile, nil
}

func RuntimeProfile(name deployment.Profile) (Profile, error) {
	switch name {
	case deployment.Development:
		return Profile{
			Name: deployment.Development, Channel: updates.BetaChannel,
			InstallationRoot:     DevelopmentInstallationRoot,
			ReleaseStateRoot:     DevelopmentReleaseStateRoot,
			RuntimeRoot:          DevelopmentRuntimeRoot,
			GuestRegistryOrigin:  developmentGuestRegistryOrigin,
			DashboardRoot:        developmentDashboardRoot,
			DashboardURL:         developmentDashboardRoot + dashboardMachinesPath,
			APIURL:               developmentAPIURL,
			TrustedRegistryHosts: []string{net.JoinHostPort(developmentSnapshotRegistryHostname, strconv.Itoa(developmentSnapshotManagerPort))},
		}, nil
	case deployment.Production:
		return Profile{
			Name: deployment.Production, Channel: updates.StableChannel,
			InstallationRoot:    productionInstallationRoot,
			ReleaseStateRoot:    productionReleaseStateRoot,
			RuntimeRoot:         productionRuntimeRoot,
			CommandLink:         productionCommandLink,
			GuestRegistryOrigin: productionGuestRegistryOrigin,
			DashboardRoot:       productionDashboardRoot,
			DashboardURL:        productionDashboardRoot + dashboardMachinesPath,
			APIURL:              ProductionAPIOrigin + apiBasePath,
			ProductionSecurity:  true,
		}, nil
	default:
		return Profile{}, fmt.Errorf("unsupported Snapflow profile %q", name)
	}
}

func (profile Profile) UpdateConfig(client *http.Client) (updates.ClientConfig, error) {
	if profile.Name != deployment.Production {
		return updates.ClientConfig{}, errors.New("only production machines install published Snapflow releases; development releases come from the development release tooling")
	}
	return updates.ClientConfig{StateRoot: profile.ReleaseStateRoot, HTTPClient: client}, nil
}
