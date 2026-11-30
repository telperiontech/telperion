/**
 * What a listener of an {@link IframeMessageHost} created without a target frame receives: the request body
 * (`data`) and the window that sent it (`sender`)
 */
export interface UpcomingMessage<T = any> {
  data: T;
  sender: Window;
}
