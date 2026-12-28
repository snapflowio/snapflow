// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { ECDSA } from "@openzeppelin-contracts/utils/cryptography/ECDSA.sol";
import { Math } from "@openzeppelin-contracts/utils/math/Math.sol";
import { EscrowHashing } from "../libraries/EscrowHashing.sol";
import { EscrowLimits } from "../libraries/EscrowLimits.sol";
import { SignerBudget } from "../libraries/SignerBudget.sol";
import { SignerGrant, SignerScope, Voucher } from "../types/EscrowTypes.sol";
import { EscrowDepositDenials } from "./EscrowDepositDenials.sol";
import { EscrowPause } from "./EscrowPause.sol";
import { EscrowSuspensions } from "./EscrowSuspensions.sol";

abstract contract EscrowSigners is EscrowSuspensions, EscrowDepositDenials, EscrowPause {
    mapping(address signer => SignerGrant) private _signers;

    function authorizeSigner(
        address signer,
        SignerScope calldata scope,
        uint256 proofDeadline,
        bytes calldata proof
    )
        external
        whenNotPaused
    {
        if (signer == address(0) || signer == msg.sender) revert InvalidSigner(signer);
        _requireChargeable(msg.sender);
        SignerGrant storage grant = _signers[signer];
        address bound = grant.customer;
        if (bound != address(0)) revert SignerAlreadyBound(signer, bound);
        if (scope.hourlyCap == 0 || scope.spendCap == 0 || !_validExpiry(scope.expiry)) revert InvalidSignerScope();
        if (proofDeadline <= block.timestamp) revert SignerProofExpired(proofDeadline);
        if (!_isSignedBy(signer, EscrowHashing.signerProofDigest(address(this), proofDeadline, msg.sender), proof)) {
            revert InvalidSignerProof(signer);
        }

        grant.customer = msg.sender;
        grant.expiry = scope.expiry;
        grant.hourlyCap = scope.hourlyCap;
        grant.spendCap = scope.spendCap;
        grant.updatedAt = unfrozenTime();
        grant.freezeOffset = _frozenSeconds();
        emit SignerAuthorized(msg.sender, signer, scope.hourlyCap, scope.spendCap, scope.expiry);
    }

    function raiseSignerLimit(
        address signer,
        uint96 hourlyCap,
        uint128 spendCap,
        uint64 expiry
    )
        external
        whenNotPaused
    {
        _requireChargeable(msg.sender);
        SignerGrant memory grant = _refilledOwnGrant(signer);
        if (grant.thawEnd != 0) revert SignerAlreadyThawing(signer, grant.thawEnd);
        if (
            hourlyCap < grant.hourlyCap || spendCap < grant.spendCap || expiry < grant.expiry
                || (hourlyCap == grant.hourlyCap && spendCap == grant.spendCap && expiry == grant.expiry)
                || !_validExpiry(expiry)
        ) revert InvalidSignerScope();
        grant.hourlyCap = hourlyCap;
        grant.spendCap = spendCap;
        grant.expiry = expiry;
        grant.freezeOffset = _frozenSeconds();
        grant.pendingHourlyCap = 0;
        grant.pendingEffectiveAt = 0;
        _storeGrant(signer, grant);
        emit SignerLimitRaised(msg.sender, signer, hourlyCap, spendCap, expiry);
    }

    function lowerSignerLimit(address signer, uint96 hourlyCap) external {
        SignerGrant memory grant = _refilledOwnGrant(signer);
        if (hourlyCap == 0 || hourlyCap >= grant.hourlyCap) revert InvalidSignerScope();
        uint64 effectiveAt = unfrozenTime() + signerThawPeriod;
        grant.pendingHourlyCap = hourlyCap;
        grant.pendingEffectiveAt = effectiveAt;
        _storeGrant(signer, grant);
        emit SignerLimitLowerScheduled(msg.sender, signer, hourlyCap, effectiveAt);
    }

    function thawSigner(address signer) external {
        SignerGrant storage grant = _ownGrant(signer);
        if (grant.thawEnd != 0) revert SignerAlreadyThawing(signer, grant.thawEnd);
        uint64 thawEnd = unfrozenTime() + signerThawPeriod;
        grant.thawEnd = thawEnd;
        emit SignerThawed(msg.sender, signer, thawEnd);
    }

    function revokeSigner(address signer) external {
        SignerGrant storage grant = _ownGrant(signer);
        uint64 thawEnd = grant.thawEnd;
        if (thawEnd == 0) revert SignerNotThawing(signer);
        if (unfrozenTime() < thawEnd) revert SignerStillThawing(signer, thawEnd);
        grant.revoked = true;
        emit SignerRevoked(msg.sender, signer);
    }

    function signerOf(address signer) external view returns (SignerGrant memory) {
        return _signers[signer];
    }

    function _authorizeVoucherSigner(
        address signer,
        Voucher calldata voucher,
        bytes32 digest,
        bytes calldata signature
    )
        internal
        returns (uint256 remaining)
    {
        address customer = voucher.customer;
        if (signer == customer) {
            if (!_isSignedBy(customer, digest, signature)) revert InvalidSignature(signer);
            return type(uint256).max;
        }
        SignerGrant memory grant = _signers[signer];
        if (grant.customer != customer || grant.revoked) revert SignerNotAuthorized(signer);
        if (!_isSignedBy(signer, digest, signature)) revert InvalidSignature(signer);
        uint64 now_ = unfrozenTime();
        uint64 expiry = grant.expiry;
        uint64 thawEnd = grant.thawEnd;
        if (
            voucher.timestamp >= expiry || now_ >= expiry - grant.freezeOffset + claimWindow
                || (thawEnd != 0 && now_ >= thawEnd)
        ) revert SignerExpired(signer);
        if (grant.spent >= grant.spendCap) revert SignerSpendCapReached(signer);

        SignerBudget.refill(grant, now_);
        _storeGrant(signer, grant);
        return Math.min(grant.available, grant.spendCap - grant.spent);
    }

    function _chargeSigner(address signer, uint128 amount) internal {
        SignerGrant storage grant = _signers[signer];
        grant.available -= amount;
        grant.spent += amount;
    }

    function _signerClaimDeadline(address customer, address signer) internal view returns (uint64) {
        SignerGrant storage grant = _signers[signer];
        if (grant.customer != customer || grant.revoked) revert SignerNotAuthorized(signer);
        uint64 deadline = grant.expiry - grant.freezeOffset + claimWindow;
        uint64 thawEnd = grant.thawEnd;
        return thawEnd != 0 && thawEnd < deadline ? thawEnd : deadline;
    }

    function _requireChargeable(address account) internal view {
        _requireNotDenied(account);
        _requireNotSuspended(account);
    }

    function _storeGrant(address signer, SignerGrant memory grant) private {
        _signers[signer] = grant;
    }

    function _ownGrant(address signer) private view returns (SignerGrant storage grant) {
        grant = _signers[signer];
        if (grant.customer != msg.sender) revert NotAuthorized(msg.sender);
        if (grant.revoked) revert SignerNotAuthorized(signer);
    }

    function _refilledOwnGrant(address signer) private view returns (SignerGrant memory grant) {
        grant = _ownGrant(signer);
        SignerBudget.refill(grant, unfrozenTime());
    }

    function _validExpiry(uint64 expiry) private view returns (bool) {
        return expiry > block.timestamp && expiry <= block.timestamp + EscrowLimits.MAX_SIGNER_LIFETIME;
    }

    function _isSignedBy(address signer, bytes32 digest, bytes calldata signature) private pure returns (bool) {
        // slither-disable-next-line unused-return
        (address recovered, ECDSA.RecoverError recoverError,) = ECDSA.tryRecoverCalldata(digest, signature);
        return recoverError == ECDSA.RecoverError.NoError && recovered == signer;
    }
}
