//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// SnapflowDepositRouter
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

export const snapflowDepositRouterAbi = [
  {
    type: 'constructor',
    inputs: [
      {
        name: 'escrow_',
        internalType: 'contract ISnapflowEscrow',
        type: 'address',
      },
    ],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'PAUSER_ROLE',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'autoSweepOf',
    outputs: [
      {
        name: '',
        internalType: 'struct AutoSweep',
        type: 'tuple',
        components: [
          { name: 'reserve', internalType: 'uint128', type: 'uint128' },
          { name: 'minAmount', internalType: 'uint128', type: 'uint128' },
          { name: 'maxRelayFee', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'payer', internalType: 'address', type: 'address' },
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'autoTopUp',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'payer', internalType: 'address', type: 'address' },
      { name: 'customer', internalType: 'address', type: 'address' },
    ],
    name: 'autoTopUpOf',
    outputs: [
      {
        name: '',
        internalType: 'struct AutoTopUp',
        type: 'tuple',
        components: [
          { name: 'minInterval', internalType: 'uint32', type: 'uint32' },
          { name: 'lastTopUpAt', internalType: 'uint64', type: 'uint64' },
          { name: 'amount', internalType: 'uint128', type: 'uint128' },
          { name: 'maxRelayFee', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'payer', internalType: 'address', type: 'address' },
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
      { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
      { name: 'validAfter', internalType: 'uint256', type: 'uint256' },
      { name: 'validBefore', internalType: 'uint256', type: 'uint256' },
      { name: 'salt', internalType: 'bytes32', type: 'bytes32' },
      { name: 'signature', internalType: 'bytes', type: 'bytes' },
    ],
    name: 'depositWithAuthorization',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
      { name: 'deadline', internalType: 'uint256', type: 'uint256' },
      { name: 'v', internalType: 'uint8', type: 'uint8' },
      { name: 'r', internalType: 'bytes32', type: 'bytes32' },
      { name: 's', internalType: 'bytes32', type: 'bytes32' },
    ],
    name: 'depositWithPermit',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'disableAutoSweep',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'disableAutoTopUp',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'escrow',
    outputs: [
      { name: '', internalType: 'contract ISnapflowEscrow', type: 'address' },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'isRelayer',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'reserve', internalType: 'uint128', type: 'uint128' },
      { name: 'minAmount', internalType: 'uint128', type: 'uint128' },
      { name: 'maxRelayFee', internalType: 'uint128', type: 'uint128' },
    ],
    name: 'setAutoSweep',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'amount', internalType: 'uint128', type: 'uint128' },
      { name: 'maxRelayFee', internalType: 'uint128', type: 'uint128' },
      { name: 'minInterval', internalType: 'uint32', type: 'uint32' },
    ],
    name: 'setAutoTopUp',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'sweep',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'sweepableOf',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'token',
    outputs: [{ name: '', internalType: 'contract IERC20', type: 'address' }],
    stateMutability: 'view',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'AutoSweepDisabled',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'reserve',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'minAmount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'maxRelayFee',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
    ],
    name: 'AutoSweepSet',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'payer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'AutoTopUpDisabled',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'payer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'relayer',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
      {
        name: 'relayFee',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'AutoTopUpExecuted',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'payer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'maxRelayFee',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'minInterval',
        internalType: 'uint32',
        type: 'uint32',
        indexed: false,
      },
    ],
    name: 'AutoTopUpSet',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'relayer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'payer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'RelayFeePaid',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'payer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'RoutedDeposit',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'relayer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
      {
        name: 'relayFee',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'Swept',
  },
  {
    type: 'error',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'AutoSweepNotEnabled',
  },
  {
    type: 'error',
    inputs: [
      { name: 'interval', internalType: 'uint32', type: 'uint32' },
      { name: 'minInterval', internalType: 'uint32', type: 'uint32' },
    ],
    name: 'AutoTopUpIntervalTooShort',
  },
  {
    type: 'error',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'room', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'AutoTopUpNoDepositRoom',
  },
  {
    type: 'error',
    inputs: [
      { name: 'payer', internalType: 'address', type: 'address' },
      { name: 'customer', internalType: 'address', type: 'address' },
    ],
    name: 'AutoTopUpNotEnabled',
  },
  {
    type: 'error',
    inputs: [
      { name: 'payer', internalType: 'address', type: 'address' },
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'nextAt', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'AutoTopUpTooSoon',
  },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'DepositRefused',
  },
  {
    type: 'error',
    inputs: [{ name: 'caller', internalType: 'address', type: 'address' }],
    name: 'NotAuthorized',
  },
  { type: 'error', inputs: [], name: 'ReentrancyGuardReentrantCall' },
  {
    type: 'error',
    inputs: [
      { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
      { name: 'maxRelayFee', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'RelayFeeTooHigh',
  },
  {
    type: 'error',
    inputs: [{ name: 'token', internalType: 'address', type: 'address' }],
    name: 'SafeERC20FailedOperation',
  },
  {
    type: 'error',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
      { name: 'minAmount', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'SweepBelowMinimum',
  },
  { type: 'error', inputs: [], name: 'ZeroAddress' },
  { type: 'error', inputs: [], name: 'ZeroAmount' },
] as const

//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// SnapflowEscrow
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

export const snapflowEscrowAbi = [
  {
    type: 'constructor',
    inputs: [
      { name: 'token_', internalType: 'contract IERC20', type: 'address' },
      {
        name: 'roles',
        internalType: 'struct EscrowRoles',
        type: 'tuple',
        components: [
          { name: 'admin', internalType: 'address', type: 'address' },
          { name: 'guardian', internalType: 'address', type: 'address' },
        ],
      },
      {
        name: 'windows',
        internalType: 'struct EscrowWindows',
        type: 'tuple',
        components: [
          { name: 'withdrawalDelay', internalType: 'uint64', type: 'uint64' },
          { name: 'claimWindow', internalType: 'uint64', type: 'uint64' },
          { name: 'signerThawPeriod', internalType: 'uint64', type: 'uint64' },
        ],
      },
      { name: 'collector_', internalType: 'address', type: 'address' },
      {
        name: 'caps',
        internalType: 'struct DepositCaps',
        type: 'tuple',
        components: [
          { name: 'total', internalType: 'uint128', type: 'uint128' },
          { name: 'perAccount', internalType: 'uint128', type: 'uint128' },
        ],
      },
      {
        name: 'limits',
        internalType: 'struct ClaimLimits',
        type: 'tuple',
        components: [
          { name: 'globalHourly', internalType: 'uint128', type: 'uint128' },
          { name: 'customerHourly', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'COMPLIANCE_ROLE',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'DEFAULT_ADMIN_ROLE',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'PAUSER_ROLE',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'accountOf',
    outputs: [
      {
        name: '',
        internalType: 'struct Account',
        type: 'tuple',
        components: [
          { name: 'free', internalType: 'uint128', type: 'uint128' },
          { name: 'pending', internalType: 'uint128', type: 'uint128' },
          { name: 'unlockAt', internalType: 'uint64', type: 'uint64' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'allowDeposits',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      {
        name: 'scope',
        internalType: 'struct SignerScope',
        type: 'tuple',
        components: [
          { name: 'hourlyCap', internalType: 'uint96', type: 'uint96' },
          { name: 'spendCap', internalType: 'uint128', type: 'uint128' },
          { name: 'expiry', internalType: 'uint64', type: 'uint64' },
        ],
      },
      { name: 'proofDeadline', internalType: 'uint256', type: 'uint256' },
      { name: 'proof', internalType: 'bytes', type: 'bytes' },
    ],
    name: 'authorizeSigner',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'availableOf',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'cancelWithdrawal',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'voucher',
        internalType: 'struct Voucher',
        type: 'tuple',
        components: [
          { name: 'customer', internalType: 'address', type: 'address' },
          { name: 'salt', internalType: 'bytes32', type: 'bytes32' },
          {
            name: 'cumulativeAmount',
            internalType: 'uint128',
            type: 'uint128',
          },
          { name: 'timestamp', internalType: 'uint64', type: 'uint64' },
          { name: 'metadata', internalType: 'bytes32', type: 'bytes32' },
        ],
      },
      { name: 'signature', internalType: 'bytes', type: 'bytes' },
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'maxAmount', internalType: 'uint128', type: 'uint128' },
    ],
    name: 'claim',
    outputs: [{ name: 'paid', internalType: 'uint128', type: 'uint128' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'items',
        internalType: 'struct ClaimItem[]',
        type: 'tuple[]',
        components: [
          {
            name: 'voucher',
            internalType: 'struct Voucher',
            type: 'tuple',
            components: [
              { name: 'customer', internalType: 'address', type: 'address' },
              { name: 'salt', internalType: 'bytes32', type: 'bytes32' },
              {
                name: 'cumulativeAmount',
                internalType: 'uint128',
                type: 'uint128',
              },
              { name: 'timestamp', internalType: 'uint64', type: 'uint64' },
              { name: 'metadata', internalType: 'bytes32', type: 'bytes32' },
            ],
          },
          { name: 'signature', internalType: 'bytes', type: 'bytes' },
          { name: 'signer', internalType: 'address', type: 'address' },
          { name: 'maxAmount', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    name: 'claimBatch',
    outputs: [{ name: 'totalPaid', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'signer', internalType: 'address', type: 'address' },
    ],
    name: 'claimDeadlineOf',
    outputs: [{ name: 'deadline', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'claimLimits',
    outputs: [
      {
        name: '',
        internalType: 'struct ClaimLimits',
        type: 'tuple',
        components: [
          { name: 'globalHourly', internalType: 'uint128', type: 'uint128' },
          { name: 'customerHourly', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'claimRoomOf',
    outputs: [
      { name: 'globalRoom', internalType: 'uint256', type: 'uint256' },
      { name: 'customerRoom', internalType: 'uint256', type: 'uint256' },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'claimWindow',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'channelId', internalType: 'bytes32', type: 'bytes32' }],
    name: 'claimedOf',
    outputs: [{ name: '', internalType: 'uint128', type: 'uint128' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'claimsFreeze',
    outputs: [
      {
        name: '',
        internalType: 'struct ClaimsFreeze',
        type: 'tuple',
        components: [
          { name: 'since', internalType: 'uint64', type: 'uint64' },
          { name: 'until', internalType: 'uint64', type: 'uint64' },
          { name: 'accumulated', internalType: 'uint64', type: 'uint64' },
          { name: 'armed', internalType: 'bool', type: 'bool' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'collector',
    outputs: [{ name: '', internalType: 'address', type: 'address' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'completeWithdrawal',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'denyDeposits',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'depositAllowed',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'depositCaps',
    outputs: [
      {
        name: '',
        internalType: 'struct DepositCaps',
        type: 'tuple',
        components: [
          { name: 'total', internalType: 'uint128', type: 'uint128' },
          { name: 'perAccount', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'depositFor',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'eip712Domain',
    outputs: [
      { name: 'fields', internalType: 'bytes1', type: 'bytes1' },
      { name: 'name', internalType: 'string', type: 'string' },
      { name: 'version', internalType: 'string', type: 'string' },
      { name: 'chainId', internalType: 'uint256', type: 'uint256' },
      { name: 'verifyingContract', internalType: 'address', type: 'address' },
      { name: 'salt', internalType: 'bytes32', type: 'bytes32' },
      { name: 'extensions', internalType: 'uint256[]', type: 'uint256[]' },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'duration', internalType: 'uint64', type: 'uint64' }],
    name: 'freezeClaims',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'role', internalType: 'bytes32', type: 'bytes32' }],
    name: 'getRoleAdmin',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'grantRole',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'hasRole',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'isSuspended',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'liftSuspension',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'limits',
        internalType: 'struct ClaimLimits',
        type: 'tuple',
        components: [
          { name: 'globalHourly', internalType: 'uint128', type: 'uint128' },
          { name: 'customerHourly', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    name: 'lowerClaimLimits',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'hourlyCap', internalType: 'uint96', type: 'uint96' },
    ],
    name: 'lowerSignerLimit',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'maxDepositOf',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'pause',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'paused',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'hourlyCap', internalType: 'uint96', type: 'uint96' },
      { name: 'spendCap', internalType: 'uint128', type: 'uint128' },
      { name: 'expiry', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'raiseSignerLimit',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'rearmClaimsFreeze',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'recoverSurplus',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'renounceRole',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'amount', internalType: 'uint256', type: 'uint256' }],
    name: 'requestWithdrawal',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'revokeRole',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'revokeSigner',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'limits',
        internalType: 'struct ClaimLimits',
        type: 'tuple',
        components: [
          { name: 'globalHourly', internalType: 'uint128', type: 'uint128' },
          { name: 'customerHourly', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    name: 'setClaimLimits',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'caps',
        internalType: 'struct DepositCaps',
        type: 'tuple',
        components: [
          { name: 'total', internalType: 'uint128', type: 'uint128' },
          { name: 'perAccount', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    name: 'setDepositCaps',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'signerOf',
    outputs: [
      {
        name: '',
        internalType: 'struct SignerGrant',
        type: 'tuple',
        components: [
          { name: 'customer', internalType: 'address', type: 'address' },
          { name: 'expiry', internalType: 'uint64', type: 'uint64' },
          { name: 'revoked', internalType: 'bool', type: 'bool' },
          { name: 'hourlyCap', internalType: 'uint96', type: 'uint96' },
          { name: 'pendingHourlyCap', internalType: 'uint96', type: 'uint96' },
          { name: 'updatedAt', internalType: 'uint64', type: 'uint64' },
          { name: 'available', internalType: 'uint128', type: 'uint128' },
          {
            name: 'pendingEffectiveAt',
            internalType: 'uint64',
            type: 'uint64',
          },
          { name: 'thawEnd', internalType: 'uint64', type: 'uint64' },
          { name: 'freezeOffset', internalType: 'uint64', type: 'uint64' },
          { name: 'remainder', internalType: 'uint16', type: 'uint16' },
          { name: 'spendCap', internalType: 'uint128', type: 'uint128' },
          { name: 'spent', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'signerThawPeriod',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'interfaceId', internalType: 'bytes4', type: 'bytes4' }],
    name: 'supportsInterface',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'reason', internalType: 'enum SuspensionReason', type: 'uint8' },
    ],
    name: 'suspendAccount',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'suspensionOf',
    outputs: [
      {
        name: '',
        internalType: 'struct Suspension',
        type: 'tuple',
        components: [
          { name: 'endsAt', internalType: 'uint64', type: 'uint64' },
          {
            name: 'reason',
            internalType: 'enum SuspensionReason',
            type: 'uint8',
          },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'suspensionUsed',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'thawSigner',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'token',
    outputs: [{ name: '', internalType: 'contract IERC20', type: 'address' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'totalHeld',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'unfrozenTime',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'unpause',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'withdrawalDelay',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'reason',
        internalType: 'enum SuspensionReason',
        type: 'uint8',
        indexed: false,
      },
      {
        name: 'endsAt',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'AccountSuspended',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'by', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'globalHourly',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'customerHourly',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
    ],
    name: 'ClaimLimitsSet',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'channelId',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
      {
        name: 'paid',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      { name: 'reason', internalType: 'bytes', type: 'bytes', indexed: false },
    ],
    name: 'ClaimResult',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'channelId',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'salt',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: false,
      },
      {
        name: 'amount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'cumulativeAmount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
    ],
    name: 'Claimed',
  },
  { type: 'event', anonymous: false, inputs: [], name: 'ClaimsFreezeRearmed' },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'by', internalType: 'address', type: 'address', indexed: true },
      { name: 'until', internalType: 'uint64', type: 'uint64', indexed: false },
    ],
    name: 'ClaimsFrozen',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'total',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'Collected',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'total',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'perAccount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
    ],
    name: 'DepositCapsSet',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'payer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'Deposited',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'DepositsAllowed',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'DepositsDenied',
  },
  { type: 'event', anonymous: false, inputs: [], name: 'EIP712DomainChanged' },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
    ],
    name: 'Paused',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32', indexed: true },
      {
        name: 'previousAdminRole',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
      {
        name: 'newAdminRole',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
    ],
    name: 'RoleAdminChanged',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32', indexed: true },
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'sender',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'RoleGranted',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32', indexed: true },
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'sender',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'RoleRevoked',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'signer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'hourlyCap',
        internalType: 'uint96',
        type: 'uint96',
        indexed: false,
      },
      {
        name: 'spendCap',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'expiry',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'SignerAuthorized',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'signer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'hourlyCap',
        internalType: 'uint96',
        type: 'uint96',
        indexed: false,
      },
      {
        name: 'effectiveAt',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'SignerLimitLowerScheduled',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'signer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'hourlyCap',
        internalType: 'uint96',
        type: 'uint96',
        indexed: false,
      },
      {
        name: 'spendCap',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'expiry',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'SignerLimitRaised',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'signer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'SignerRevoked',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'signer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'thawEnd',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'SignerThawed',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'to', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'SurplusRecovered',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'SuspensionLifted',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
    ],
    name: 'Unpaused',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
    ],
    name: 'WithdrawalCancelled',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
      {
        name: 'pending',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'unlockAt',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'WithdrawalRequested',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'Withdrawn',
  },
  { type: 'error', inputs: [], name: 'AccessControlBadConfirmation' },
  {
    type: 'error',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'neededRole', internalType: 'bytes32', type: 'bytes32' },
    ],
    name: 'AccessControlUnauthorizedAccount',
  },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'AccountDenied',
  },
  {
    type: 'error',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
      { name: 'room', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'AccountDepositCapExceeded',
  },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'AccountNotSuspended',
  },
  { type: 'error', inputs: [], name: 'AdminRoleLocked' },
  {
    type: 'error',
    inputs: [
      { name: 'size', internalType: 'uint256', type: 'uint256' },
      { name: 'maxSize', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'BatchTooLarge',
  },
  { type: 'error', inputs: [], name: 'ClaimItemOutOfGas' },
  {
    type: 'error',
    inputs: [{ name: 'window', internalType: 'uint64', type: 'uint64' }],
    name: 'ClaimWindowOutOfRange',
  },
  {
    type: 'error',
    inputs: [{ name: 'until', internalType: 'uint64', type: 'uint64' }],
    name: 'ClaimsAreFrozen',
  },
  { type: 'error', inputs: [], name: 'ClaimsFreezeArmed' },
  {
    type: 'error',
    inputs: [{ name: 'rearmAt', internalType: 'uint64', type: 'uint64' }],
    name: 'ClaimsFreezeCoolingDown',
  },
  {
    type: 'error',
    inputs: [
      { name: 'duration', internalType: 'uint64', type: 'uint64' },
      { name: 'maxDuration', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'ClaimsFreezeTooLong',
  },
  { type: 'error', inputs: [], name: 'ClaimsFreezeUnavailable' },
  {
    type: 'error',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'CustomerClaimLimitReached',
  },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'DepositsAlreadyDenied',
  },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'DepositsNotDenied',
  },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'DepositsRefused',
  },
  { type: 'error', inputs: [], name: 'EmptyBatch' },
  { type: 'error', inputs: [], name: 'EnforcedPause' },
  {
    type: 'error',
    inputs: [
      { name: 'balance', internalType: 'uint256', type: 'uint256' },
      { name: 'held', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'EscrowInsolvent',
  },
  { type: 'error', inputs: [], name: 'ExpectedPause' },
  { type: 'error', inputs: [], name: 'GlobalClaimLimitReached' },
  {
    type: 'error',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'InsufficientBalance',
  },
  {
    type: 'error',
    inputs: [{ name: 'index', internalType: 'uint256', type: 'uint256' }],
    name: 'InsufficientBatchGas',
  },
  {
    type: 'error',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'requested', internalType: 'uint256', type: 'uint256' },
      { name: 'available', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'InsufficientFreeBalance',
  },
  { type: 'error', inputs: [], name: 'InvalidClaimLimits' },
  { type: 'error', inputs: [], name: 'InvalidDepositCaps' },
  { type: 'error', inputs: [], name: 'InvalidRoles' },
  { type: 'error', inputs: [], name: 'InvalidShortString' },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'InvalidSignature',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'InvalidSigner',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'InvalidSignerProof',
  },
  { type: 'error', inputs: [], name: 'InvalidSignerScope' },
  {
    type: 'error',
    inputs: [{ name: 'channelId', internalType: 'bytes32', type: 'bytes32' }],
    name: 'InvalidVoucherTerms',
  },
  { type: 'error', inputs: [], name: 'NoSurplus' },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'NoWithdrawalPending',
  },
  {
    type: 'error',
    inputs: [{ name: 'caller', internalType: 'address', type: 'address' }],
    name: 'NotAuthorized',
  },
  {
    type: 'error',
    inputs: [{ name: 'channelId', internalType: 'bytes32', type: 'bytes32' }],
    name: 'NothingToClaim',
  },
  { type: 'error', inputs: [], name: 'ReentrancyGuardReentrantCall' },
  {
    type: 'error',
    inputs: [
      { name: 'bits', internalType: 'uint8', type: 'uint8' },
      { name: 'value', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'SafeCastOverflowedUintDowncast',
  },
  {
    type: 'error',
    inputs: [{ name: 'token', internalType: 'address', type: 'address' }],
    name: 'SafeERC20FailedOperation',
  },
  {
    type: 'error',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'customer', internalType: 'address', type: 'address' },
    ],
    name: 'SignerAlreadyBound',
  },
  {
    type: 'error',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'thawEnd', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'SignerAlreadyThawing',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'SignerCapReached',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'SignerExpired',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'SignerNotAuthorized',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'SignerNotThawing',
  },
  {
    type: 'error',
    inputs: [{ name: 'deadline', internalType: 'uint256', type: 'uint256' }],
    name: 'SignerProofExpired',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'SignerSpendCapReached',
  },
  {
    type: 'error',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'thawEnd', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'SignerStillThawing',
  },
  {
    type: 'error',
    inputs: [{ name: 'period', internalType: 'uint64', type: 'uint64' }],
    name: 'SignerThawPeriodOutOfRange',
  },
  {
    type: 'error',
    inputs: [{ name: 'str', internalType: 'string', type: 'string' }],
    name: 'StringTooLong',
  },
  {
    type: 'error',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'endsAt', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'Suspended',
  },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'SuspensionAlreadyUsed',
  },
  {
    type: 'error',
    inputs: [
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
      { name: 'room', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'TotalDepositCapExceeded',
  },
  {
    type: 'error',
    inputs: [{ name: 'timestamp', internalType: 'uint64', type: 'uint64' }],
    name: 'VoucherFromFuture',
  },
  {
    type: 'error',
    inputs: [{ name: 'delay', internalType: 'uint64', type: 'uint64' }],
    name: 'WithdrawalDelayOutOfRange',
  },
  {
    type: 'error',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'unlockAt', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'WithdrawalLocked',
  },
  { type: 'error', inputs: [], name: 'ZeroAddress' },
  { type: 'error', inputs: [], name: 'ZeroAmount' },
] as const

//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// snapflowEscrow runtime code
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

export const snapflowEscrowRuntimeCode = {
  hash: '0x142b2dae9fde839616b355f515d293b78d9f6f3fa7e53b14e09d1b66480ea3b4',
  immutableRanges: [
    {
      start: 653,
      length: 32,
    },
    {
      start: 1689,
      length: 32,
    },
    {
      start: 2059,
      length: 32,
    },
    {
      start: 2197,
      length: 32,
    },
    {
      start: 2552,
      length: 32,
    },
    {
      start: 3192,
      length: 32,
    },
    {
      start: 3359,
      length: 32,
    },
    {
      start: 3400,
      length: 32,
    },
    {
      start: 3946,
      length: 32,
    },
    {
      start: 4045,
      length: 32,
    },
    {
      start: 6364,
      length: 32,
    },
    {
      start: 9486,
      length: 32,
    },
    {
      start: 11470,
      length: 32,
    },
    {
      start: 12474,
      length: 32,
    },
    {
      start: 13221,
      length: 32,
    },
    {
      start: 14352,
      length: 32,
    },
    {
      start: 16297,
      length: 32,
    },
    {
      start: 16884,
      length: 32,
    },
    {
      start: 16938,
      length: 32,
    },
    {
      start: 17017,
      length: 32,
    },
    {
      start: 17055,
      length: 32,
    },
    {
      start: 17127,
      length: 32,
    },
  ],
} as const

//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// snapflowDepositRouter runtime code
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

export const snapflowDepositRouterRuntimeCode = {
  hash: '0x97830d1f1efd1d1508d37c1671b0519a4f006802e7e9df6364f6aa76a566f248',
  immutableRanges: [
    {
      start: 211,
      length: 32,
    },
    {
      start: 342,
      length: 32,
    },
    {
      start: 1650,
      length: 32,
    },
    {
      start: 2249,
      length: 32,
    },
    {
      start: 2456,
      length: 32,
    },
    {
      start: 3010,
      length: 32,
    },
    {
      start: 3182,
      length: 32,
    },
    {
      start: 3484,
      length: 32,
    },
    {
      start: 4305,
      length: 32,
    },
    {
      start: 4573,
      length: 32,
    },
    {
      start: 4734,
      length: 32,
    },
    {
      start: 5242,
      length: 32,
    },
    {
      start: 5383,
      length: 32,
    },
    {
      start: 5645,
      length: 32,
    },
  ],
} as const
