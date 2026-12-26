// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package updates

import (
	"bytes"
	"fmt"

	"github.com/sigstore/sigstore-go/pkg/bundle"
	"github.com/sigstore/sigstore-go/pkg/root"
	sigstoretuf "github.com/sigstore/sigstore-go/pkg/tuf"
	"github.com/sigstore/sigstore-go/pkg/verify"
	"github.com/snapflowio/common-go/pkg/trustedpath"
)

const (
	ReleaseSignerIssuer   = "https://token.actions.githubusercontent.com"
	ReleaseSignerIdentity = "https://github.com/" + ReleaseRepository + "/.github/workflows/release.yml@refs/heads/main"

	checksumsAssetName      = "SHA256SUMS"
	signatureAssetName      = checksumsAssetName + ".sigstore.json"
	maximumChecksumsBytes   = 64 * 1024
	maximumSignatureBytes   = 1024 * 1024
	trustDirectoryName      = "sigstore"
	trustDirectoryMode      = 0o700
	requiredSignatureProofs = 1
)

func verifyChecksumsSignature(trustRoot string, checksums, encodedBundle []byte) error {
	if err := trustedpath.Create(trustRoot, trustDirectoryMode); err != nil {
		return fmt.Errorf("create the Sigstore trust cache: %w", err)
	}
	trusted, err := root.FetchTrustedRootWithOptions(sigstoretuf.DefaultOptions().WithCachePath(trustRoot))
	if err != nil {
		return fmt.Errorf("refresh the Sigstore trust root: %w", err)
	}
	verifier, err := verify.NewVerifier(trusted,
		verify.WithSignedCertificateTimestamps(requiredSignatureProofs),
		verify.WithTransparencyLog(requiredSignatureProofs),
		verify.WithObserverTimestamps(requiredSignatureProofs),
	)
	if err != nil {
		return fmt.Errorf("create the Sigstore verifier: %w", err)
	}
	identity, err := verify.NewShortCertificateIdentity(ReleaseSignerIssuer, "", ReleaseSignerIdentity, "")
	if err != nil {
		return fmt.Errorf("create the release signer identity: %w", err)
	}
	signed := &bundle.Bundle{}
	if err := signed.UnmarshalJSON(encodedBundle); err != nil {
		return fmt.Errorf("decode the release signature bundle: %w", err)
	}
	policy := verify.NewPolicy(verify.WithArtifact(bytes.NewReader(checksums)), verify.WithCertificateIdentity(identity))
	if _, err := verifier.Verify(signed, policy); err != nil {
		return fmt.Errorf("the release checksums are not signed by %s: %w", ReleaseSignerIdentity, err)
	}
	return nil
}
