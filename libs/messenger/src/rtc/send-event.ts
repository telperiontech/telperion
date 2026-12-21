import { EventMessage } from '../event-message.interface';

/**
 * Sends an event over the data channel once it is open, as `type: 'event'`. Throws when the channel is
 * not open by then, and the publish decorator drops the event.
 *
 * @param channelOpen The data channel, once open
 * @param event The event to send
 */
export async function sendEvent(channelOpen: Promise<RTCDataChannel>, event: EventMessage): Promise<void> {
  const dataChannel = await channelOpen;

  dataChannel.send(JSON.stringify({ ...event, type: 'event' }));
}
