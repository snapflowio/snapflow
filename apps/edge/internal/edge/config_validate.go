// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package edge

import (
	"fmt"
	"net/url"
	"strings"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/deployment"
)

const (
	httpScheme    = "http"
	httpsScheme   = "https"
	pathSeparator = "/"
)

func (config Config) Validate() error {
	validators := [...]func() error{
		config.validateAPIURL,
		config.validateEdgeID,
		config.validateHostedIdentity,
		config.validateOrigin,
	}
	for _, validate := range validators {
		if err := validate(); err != nil {
			return err
		}
	}
	return nil
}

func (config Config) validateAPIURL() error {
	apiURL, err := url.Parse(config.Control.APIURL)
	if err != nil || !apiURL.IsAbs() || apiURL.Host == "" ||
		(apiURL.Scheme != httpsScheme && apiURL.Scheme != httpScheme) {
		return fmt.Errorf(
			"%s must be an absolute HTTP or HTTPS URL",
			APIURLEnvironmentVariable,
		)
	}
	if strings.TrimRight(apiURL.Path, pathSeparator) != RequiredAPIBasePath ||
		apiURL.User != nil || apiURL.RawQuery != "" || apiURL.Fragment != "" {
		return fmt.Errorf(
			"%s must be an API base URL ending in %s without credentials, query parameters, or a fragment",
			APIURLEnvironmentVariable,
			RequiredAPIBasePath,
		)
	}
	return nil
}

func (config Config) validateOrigin() error {
	if err := config.Origin.Validate(); err != nil {
		return fmt.Errorf("%s and %s: %w", OriginSiteEnvironmentVariable, OriginHostsEnvironmentVariable, err)
	}
	return nil
}

func (config Config) validateEdgeID() error {
	if uuid.Validate(config.EdgeID) != nil {
		return fmt.Errorf("%s must be a UUID", EdgeIDEnvironmentVariable)
	}
	return nil
}

func (config Config) validateHostedIdentity() error {
	if config.Profile != deployment.Production {
		return nil
	}
	for key, development := range map[string]bool{
		APIURLEnvironmentVariable: config.Control.APIURL == DevelopmentAPIURL,
		EdgeIDEnvironmentVariable: config.EdgeID == DevelopmentEdgeID,
	} {
		if development {
			return fmt.Errorf("%s must not use the development value in the %s profile", key, config.Profile)
		}
	}
	if apiURL, err := url.Parse(config.Control.APIURL); err != nil || apiURL.Scheme != httpsScheme {
		return fmt.Errorf("%s must use HTTPS in the %s profile", APIURLEnvironmentVariable, config.Profile)
	}
	return nil
}
