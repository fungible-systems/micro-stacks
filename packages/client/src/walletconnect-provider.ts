import SignClient from '@walletconnect/sign-client';
import type { SessionTypes, SignClientTypes } from '@walletconnect/types';
import type { StacksSessionState, FinishedTxData, SignatureData } from 'micro-stacks/connect';

export interface WalletConnectConfig {
  projectId: string;
  appName: string;
  appDescription?: string;
  appUrl?: string;
  appIconUrl?: string;
  chains?: string[];
  methods?: string[];
  events?: string[];
  onDisplayUri?: (uri: string) => void;
}

export interface WalletConnectSession {
  topic: string;
  accounts: string[];
  chainId: string;
}

/**
 * WalletConnect provider for Stacks blockchain
 * Implements connection and signing methods compatible with StacksProvider interface
 */
export class WalletConnectProvider {
  private signClient: SignClient | undefined;
  private session: SessionTypes.Struct | undefined;
  private config: WalletConnectConfig;
  private onDisplayUri?: (uri: string) => void;

  constructor(config: WalletConnectConfig) {
    this.config = config;
    this.onDisplayUri = config.onDisplayUri;
  }

  /**
   * Initialize the WalletConnect SignClient
   */
  async initialize(): Promise<void> {
    if (this.signClient) {
      return; // Already initialized
    }

    this.signClient = await SignClient.init({
      projectId: this.config.projectId,
      metadata: {
        name: this.config.appName,
        description: this.config.appDescription || this.config.appName,
        url: this.config.appUrl || (typeof window !== 'undefined' ? window.location.origin : ''),
        icons: this.config.appIconUrl ? [this.config.appIconUrl] : [],
      },
    });

    // Set up event listeners with correct types
    this.signClient.on('session_event', this.handleSessionEvent.bind(this) as any);
    this.signClient.on('session_update', this.handleSessionUpdate.bind(this) as any);
    this.signClient.on('session_delete', this.handleDisconnect.bind(this) as any);

    // Restore existing session if available
    this.restoreSession();
  }

  /**
   * Restore existing WalletConnect session if available
   */
  private restoreSession(): void {
    if (!this.signClient) return;

    const sessions = this.signClient.session.getAll();
    if (sessions.length > 0) {
      // Use the most recent session
      this.session = sessions[sessions.length - 1];
    }
  }

  /**
   * Connect to a wallet via WalletConnect
   */
  async connect(_chainId = 'stacks:1'): Promise<StacksSessionState> {
    if (!this.signClient) {
      throw new Error('WalletConnect client not initialized. Call initialize() first.');
    }

    const chains = this.config.chains || ['stacks:1', 'stacks:2147483648'];
    const methods = this.config.methods || [
      'stacks_signTransaction',
      'stacks_signMessage',
      'stacks_signStructuredData',
      'stacks_getAccounts',
    ];
    const events = this.config.events || ['accountsChanged', 'chainChanged'];

    try {
      const { uri, approval } = await this.signClient.connect({
        requiredNamespaces: {
          stacks: {
            methods,
            chains,
            events,
          },
        },
      });

      // Display QR code or deep link
      if (uri && this.onDisplayUri) {
        this.onDisplayUri(uri);
      }

      // Wait for wallet approval
      this.session = await approval();

      // Parse session and return Stacks session state
      return this.parseSession(this.session);
    } catch (error) {
      throw new Error(`WalletConnect connection failed: ${(error as Error).message}`);
    }
  }

  /**
   * Parse WalletConnect session into StacksSessionState format
   */
  private parseSession(session: SessionTypes.Struct): StacksSessionState {
    const stacksNamespace = session.namespaces.stacks;
    if (!stacksNamespace || !stacksNamespace.accounts.length) {
      throw new Error('No Stacks accounts found in WalletConnect session');
    }

    // Parse CAIP-10 account format: "stacks:1:SP2..."
    const account = stacksNamespace.accounts[0];
    const parts = account.split(':');
    const address = parts[2]; // The actual Stacks address

    return {
      addresses: {
        mainnet: address,
        testnet: address, // Will be converted by client if needed
      },
      appPrivateKey: '', // Not available in WalletConnect
      decentralizedID: `did:stacks:${address}`,
      profile_url: '',
      hubUrl: '', // Not available in WalletConnect
      username: null, // Not available in WalletConnect
      profile: {
        stxAddress: {
          mainnet: address,
          testnet: address,
        },
      },
    };
  }

  /**
   * Sign a transaction via WalletConnect
   */
  async signTransaction(payload: string): Promise<FinishedTxData> {
    if (!this.signClient || !this.session) {
      throw new Error('No active WalletConnect session');
    }

    try {
      const result = await this.signClient.request<FinishedTxData>({
        topic: this.session.topic,
        chainId: this.getCurrentChainId(),
        request: {
          method: 'stacks_signTransaction',
          params: { transaction: payload },
        },
      });

      return result;
    } catch (error) {
      throw new Error(`Transaction signing failed: ${(error as Error).message}`);
    }
  }

  /**
   * Sign a message via WalletConnect
   */
  async signMessage(payload: string): Promise<SignatureData> {
    if (!this.signClient || !this.session) {
      throw new Error('No active WalletConnect session');
    }

    try {
      const result = await this.signClient.request<SignatureData>({
        topic: this.session.topic,
        chainId: this.getCurrentChainId(),
        request: {
          method: 'stacks_signMessage',
          params: { message: payload },
        },
      });

      return result;
    } catch (error) {
      throw new Error(`Message signing failed: ${(error as Error).message}`);
    }
  }

  /**
   * Sign structured data via WalletConnect
   */
  async signStructuredData(payload: string): Promise<SignatureData> {
    if (!this.signClient || !this.session) {
      throw new Error('No active WalletConnect session');
    }

    try {
      const result = await this.signClient.request<SignatureData>({
        topic: this.session.topic,
        chainId: this.getCurrentChainId(),
        request: {
          method: 'stacks_signStructuredData',
          params: { structuredData: payload },
        },
      });

      return result;
    } catch (error) {
      throw new Error(`Structured data signing failed: ${(error as Error).message}`);
    }
  }

  /**
   * Disconnect the WalletConnect session
   */
  async disconnect(): Promise<void> {
    if (this.signClient && this.session) {
      await this.signClient.disconnect({
        topic: this.session.topic,
        reason: {
          code: 6000,
          message: 'User disconnected',
        },
      });
      this.session = undefined;
    }
  }

  /**
   * Get current chain ID from session
   */
  private getCurrentChainId(): string {
    if (!this.session) {
      return 'stacks:1'; // Default to mainnet
    }

    const stacksNamespace = this.session.namespaces.stacks;
    return stacksNamespace?.chains?.[0] || 'stacks:1';
  }

  /**
   * Check if there's an active session
   */
  isConnected(): boolean {
    return !!this.session;
  }

  /**
   * Get current session info
   */
  getSession(): WalletConnectSession | undefined {
    if (!this.session) return undefined;

    const stacksNamespace = this.session.namespaces.stacks;
    return {
      topic: this.session.topic,
      accounts: stacksNamespace?.accounts || [],
      chainId: this.getCurrentChainId(),
    };
  }

  /**
   * Handle session events
   */
  private handleSessionEvent(event: SignClientTypes.Event): void {
    console.log('[WalletConnect] Session event:', event);
  }

  /**
   * Handle session updates
   */
  private handleSessionUpdate(event: { topic: string; params: any }): void {
    console.log('[WalletConnect] Session update:', event);
    if (this.session && event.topic === this.session.topic) {
      // Update session with new params
      this.session = {
        ...this.session,
        ...event.params,
      };
    }
  }

  /**
   * Handle session disconnect
   */
  private handleDisconnect(event: { topic: string }): void {
    console.log('[WalletConnect] Session disconnected:', event);
    if (this.session && event.topic === this.session.topic) {
      this.session = undefined;
    }
  }
}
