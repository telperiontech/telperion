/** An open data channel whose frames the test writes itself, as a peer with another implementation would */
export class FakeChannel extends EventTarget {
  readonly readyState = 'open';
  readonly sent: Record<string, unknown>[] = [];

  /** A connection that hands out this channel */
  readonly connection = { createDataChannel: () => this } as unknown as RTCPeerConnection;

  send(text: string): void {
    this.sent.push(JSON.parse(text));
  }

  close(): void {
    this.dispatchEvent(new Event('close'));
  }

  receive(data: unknown): void {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}
