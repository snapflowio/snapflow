// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package routes

import (
	"bytes"
	"errors"
	"fmt"
	"strings"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"golang.org/x/crypto/bcrypt"
)

const (
	maximumHTTPBasicCredentials    = 32
	maximumHTTPBasicUsernameLength = 255
	maximumHTTPBasicBcryptCost     = 12
	basicAuthUsernameSeparator     = ":"
)

type HTTPBasicCredential struct {
	Username     string
	PasswordHash []byte
}

func (credential HTTPBasicCredential) Equal(other HTTPBasicCredential) bool {
	return credential.Username == other.Username &&
		bytes.Equal(credential.PasswordHash, other.PasswordHash)
}

func parseHTTPBasicCredentials(values []apiclient.EdgeHttpBasicCredential) ([]HTTPBasicCredential, error) {
	if len(values) > maximumHTTPBasicCredentials {
		return nil, fmt.Errorf("HTTP route may have at most %d basic auth users", maximumHTTPBasicCredentials)
	}
	credentials := make([]HTTPBasicCredential, 0, len(values))
	seen := make(map[string]struct{}, len(values))
	for _, value := range values {
		if !validBasicAuthUsername(value.Username) {
			return nil, errors.New("HTTP route basic auth username is invalid")
		}
		if _, exists := seen[value.Username]; exists {
			return nil, fmt.Errorf("duplicate HTTP route basic auth username %q", value.Username)
		}
		seen[value.Username] = struct{}{}
		hash := []byte(value.PasswordHash)
		cost, err := bcrypt.Cost(hash)
		if err != nil {
			return nil, fmt.Errorf("HTTP route basic auth password hash: %w", err)
		}
		if cost > maximumHTTPBasicBcryptCost {
			return nil, fmt.Errorf(
				"HTTP route basic auth password hash has bcrypt cost %d, maximum is %d",
				cost,
				maximumHTTPBasicBcryptCost,
			)
		}
		credentials = append(credentials, HTTPBasicCredential{
			Username:     value.Username,
			PasswordHash: hash,
		})
	}
	return credentials, nil
}

func validBasicAuthUsername(value string) bool {
	return value != "" && len(value) <= maximumHTTPBasicUsernameLength &&
		!strings.Contains(value, basicAuthUsernameSeparator)
}

func validUpstreamPathPrefix(value string) bool {
	return value == "" || (isCanonicalText(value) && validHTTPRoutePath(value) &&
		len(value) <= maximumHTTPRoutePathLength)
}

type httpPolicyRules struct {
	upstreamPathPrefix string
	redirects          []HTTPRedirect
	rejectedRedirects  []error
	basicAuth          []HTTPBasicCredential
}

func parseHTTPPolicyRules(
	policy apiclient.EdgeHttpRoutePolicy,
	patterns redirectPatterns,
) (httpPolicyRules, error) {
	if !validUpstreamPathPrefix(policy.UpstreamPathPrefix) {
		return httpPolicyRules{}, errors.New("machine HTTP route upstream path prefix is invalid")
	}
	redirects, rejectedRedirects, err := parseHTTPRedirects(policy.Redirects, patterns)
	if err != nil {
		return httpPolicyRules{}, err
	}
	basicAuth, err := parseHTTPBasicCredentials(policy.BasicAuth)
	if err != nil {
		return httpPolicyRules{}, err
	}
	return httpPolicyRules{
		upstreamPathPrefix: policy.UpstreamPathPrefix,
		redirects:          redirects,
		rejectedRedirects:  rejectedRedirects,
		basicAuth:          basicAuth,
	}, nil
}
