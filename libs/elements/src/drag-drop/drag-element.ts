import { domGlobal } from "../utils/dom-global";
import { defer } from "@telperion/js-utils/function/defer";
import { LitElement, css, html, type CSSResultGroup, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";

import { adoptDocumentStyles } from "@telperion/dom-utils/style/adopt-document-styles";
import type { DropZoneElement } from "./dropzone-element";
import { ACCEPT_DROP_PROP, REGISTER_HANDLE_PROP, UNREGISTER_HANDLE_PROP } from "./private-props";
import { DragDropEvent } from "./drag-drop-event";
import type { DragHandleElement } from "./drag-handle-element";

declare global {
  interface HTMLElementTagNameMap {
    /**
     * Makes its content draggable. While dragged, the element itself follows the
     * pointer (`position: fixed`, driven by CSS custom properties) instead of the
     * browser's translucent drag image. On release it animates back to where it
     * came from, or into the rectangle a `<tp-dropzone>` accepted it into.
     *
     * Give it a `name` so drop zones can filter it with `accept`, and carry data
     * with `data-drag-*` attributes (read back from `event.dragData`).
     *
     * Custom elements are `display: inline` by default: give `tp-drag` (and
     * `tp-drag-clone`, when using `replaceclone`) a `display` of your choice.
     *
     * @example
     * ```html
     * <tp-drag name="card" data-drag-id="42" replaceclone>Drag me</tp-drag>
     *
     * <tp-dropzone accept="card">Drop here</tp-dropzone>
     * ```
     *
     * @attr {string} name - Identifies the element to drop zones; matched against their `accept` list.
     * @attr {"move" | "copyMove"} [draggingstrategy=move] - Sets `dataTransfer.effectAllowed`. Both values animate the same way.
     * @attr {boolean} replaceclone - Leaves a `<tp-drag-clone>` copy in place while dragging, so the layout doesn't collapse.
     * @attr {boolean} disabled - Prevents dragging.
     * @attr {boolean} dragging - Read-only. Set while the element is being dragged.
     * @attr {boolean} dragend - Read-only. Set during the release animation.
     * @attr {string} draggedover - Read-only. The `name` of the accepting drop zone under the pointer (empty if it has none).
     * @attr {boolean} dropaccepted - Read-only. Set once a drop zone called `acceptDrop()`, until the release animation ends.
     *
     * @fires tp-drag-start - Dragging started (the element is already `[dragging]`).
     * @fires tp-drag-end - Dragging finished, after the release animation.
     * @fires tp-drag-zone-enter - The pointer entered an accepting drop zone.
     * @fires tp-drag-zone-leave - The pointer left an accepting drop zone.
     * @fires tp-drag-zone-over - The pointer moves over an accepting drop zone (fires continuously).
     * @fires tp-drag-drop - The element was dropped on an accepting drop zone.
     *
     * @cssprop --tp-drag-offset-x - Horizontal offset of the dragged element from the pointer. Defaults to `0px`.
     * @cssprop --tp-drag-offset-y - Vertical offset of the dragged element from the pointer. Defaults to `0px`.
     * @cssprop --tp-drag-z-index - The `z-index` of the element while dragged. Defaults to `100`.
     */
    "tp-drag": DragElement;
  }
}

/**
 * `<tp-drag>` &mdash; makes its content draggable: the element itself follows the pointer and, on
 * release, animates back or into the `<tp-dropzone>` that accepted it. `name` is what drop zones
 * filter by, `data-drag-*` attributes travel along as `event.dragData`.
 */
export class DragElement extends LitElement {
  /**
   * A transparent image used as a drag image to prevent flickering during drag operations.
   * This image is used when the drag image is not set explicitly.
   * It is a 1x1 pixel transparent PNG.
   */
  declare private static TRANSPARENT_IMAGE: HTMLImageElement;

  /**
   * Document-level `@property` registrations for drag-and-drop, adopted once as a
   * constructed stylesheet.
   */
  private static readonly GLOBAL_STYLE = css`
    @property --tp-drag-offset-x {
      syntax: '<length>';
      initial-value: 0px;
      inherits: true;
    }

    @property --tp-drag-offset-y {
      syntax: '<length>';
      initial-value: 0px;
      inherits: true;
    }
  `;

  /**
   * An observer for monitoring changes to drag-related attributes.
   */
  private static DRAG_DATA_OBSERVER = new (domGlobal("MutationObserver"))(records => {
    for (const { attributeName, target } of records) {
      if (!attributeName?.startsWith('data-drag-')) continue;

      const element = <DragElement>target;

      element.dragData[attributeName.replace('data-drag-', '')] = element.getAttribute(attributeName)!;
    }
  });

  static override styles: CSSResultGroup = css`
    :host {
      --tp-drag-diff-x: calc(var(--tp-drag-cx) - var(--tp-drag-x));
      --tp-drag-diff-y: calc(var(--tp-drag-cy) - var(--tp-drag-y));
    }

    :host([draggingstrategy="move"]),
    :host([draggingstrategy="copyMove"]) {
      transition-duration: .2s;
      transition-timing-function: ease-out;
      transition-property: none;
    }

    /*
     * The geometry of a drag is !important: an important rule of the shadow root beats the page's normal
     * rules, so a consumer's own position, left, top, width or height (e.g. a grid cell's position: relative)
     * cannot turn the fixed positioning into an offset.
     */
    :host([draggingstrategy="move"][dragging]),
    :host([draggingstrategy="copyMove"][dragging]) {
      position: fixed !important;
      width: var(--tp-drag-width) !important;
      height: var(--tp-drag-height) !important;
      left: calc(var(--tp-drag-left) + var(--tp-drag-diff-x) + var(--tp-drag-offset-x)) !important;
      top: calc(var(--tp-drag-top) + var(--tp-drag-diff-y) + var(--tp-drag-offset-y)) !important;
      transform-origin: calc(var(--tp-drag-x) - var(--tp-drag-left)) calc(var(--tp-drag-y) - var(--tp-drag-top));
      z-index: var(--tp-drag-z-index, 100) !important;
    }

    :host([draggingstrategy="move"][dragend]),
    :host([draggingstrategy="copyMove"][dragend]) {
      left: var(--tp-drag-left) !important;
      top: var(--tp-drag-top) !important;
      transition-property: all !important;
    }

    :host([draggingstrategy="move"][dragend][dropaccepted]),
    :host([draggingstrategy="copyMove"][dragend][dropaccepted]) {
      left: var(--tp-drag-target-left) !important;
      top: var(--tp-drag-target-top) !important;
      width: var(--tp-drag-target-width) !important;
      height: var(--tp-drag-target-height) !important;
    }
  `;

  static {
    this.TRANSPARENT_IMAGE = new (domGlobal("Image"))(1, 1);
    this.TRANSPARENT_IMAGE.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z/C/HgAGgwJ/lK3Q6wAAAABJRU5ErkJggg==';

    adoptDocumentStyles(this.GLOBAL_STYLE);
  }

  /**
   * Values of the element's `data-drag-*` attributes, keyed without the prefix
   * (`data-drag-id="42"` → `{ id: "42" }`). Kept in sync with attribute changes.
   */
  readonly dragData: Record<string, string> = {};

  /**
   * Pre-drag data used to store the initial state of the element before dragging starts.
   */
  readonly preDragData = {
    boundingRect: null! as DOMRect,
    dragStartEvent: null! as DragEvent,
    styles: {
      pointerEvents: ''
    }
  };

  /**
   * A weak reference to the currently accepted drop zone.
   * This is used to track which drop zone the element is currently accepted in.
   */
  #acceptedDropzone: WeakRef<DropZoneElement> | null = null;

  /**
   * A weak reference to the clone of the element created during dragging.
   * This is used to manage the clone's lifecycle and properties.
   */
  #clone: WeakRef<HTMLElement> = null!;

  /**
   * A set of drag handles associated with the element.
   */
  #handles = new Set<DragHandleElement>();

  /**
   * Returns the clone of the element if it exists.
   * This is used to access the clone during drag operations.
   */
  get clone() { return this.#clone.deref(); }

  /**
   * The name of the element, used for identification in drag-and-drop operations.
   * This helps the dropzones to accept or reject the drag based on the name.
   */
  @property({ type: String })
  declare name: string;

  /**
   * The `dataTransfer.effectAllowed` of the drag. Both values animate the same way;
   * the element itself always moves (nothing is copied).
   */
  @property({ type: String, reflect: true, attribute: "draggingstrategy" })
  draggingStrategy: 'move' | 'copyMove' = 'move';

  /**
   * The group name for the drag element.
   * This is used to group elements together for drag-and-drop operations.
   * Elements with the same group name can interact with each other during drag-and-drop.
   *
   * !!! Not implemented yet !!!
   */
  @property({ type: String, attribute: "draggroup" })
  declare dragGroup: string;

  /**
   * Leaves a `<tp-drag-clone>` placeholder in the element's place while it is dragged,
   * so surrounding content doesn't reflow. The placeholder copies the element's attributes
   * (except `dragging`, `replaceclone` and `draggable`) and child nodes; style it with the
   * `tp-drag-clone` selector. It is removed when the drag ends.
   */
  @property({ type: Boolean, attribute: "replaceclone" })
  declare replaceClone: boolean;

  /**
   * Indicates whether the element is currently being dragged.
   */
  @property({ type: Boolean, reflect: true })
  dragging = false;

  /**
   * Indicates whether the drag operation has ended.
   * This is used to manage the state of the element after dragging.
   */
  @property({ type: Boolean, reflect: true })
  dragend = false;

  /**
   * The ID of the drop zone the element is currently over.
   */
  @property({ type: String, reflect: true, attribute: "draggedover" })
  draggedOver: string | null = null;

  /**
   * Indicates whether the element has been accepted by a drop zone.
   * This is used to manage the state of the element during drag-and-drop operations.
   */
  @property({ type: Boolean, reflect: true, attribute: "dropaccepted" })
  dropAccepted = false;

  /**
   * Indicates whether the drag element is disabled.
   * When disabled, the element cannot be dragged.
   */
  @property({ type: Boolean, reflect: true })
  declare disabled: boolean;

  override connectedCallback(): void {
    super.connectedCallback();

    // Set the draggable attribute to true to enable dragging.
    this.draggable = true;

    // Set up the drag data attributes observer to monitor changes to drag-related attributes.
    this.#setUpDragDataAttrs();

    // Add event listeners for drag events.
    this.addEventListener('dragstart', this.#handleDragStart);
    this.addEventListener('dragend', this.#handleDragEnd);
    this.addEventListener('drag', this.#handleDrag);
    this.addEventListener('tp-drag-zone-enter', this.#handleDropZoneEnter);
    this.addEventListener('tp-drag-zone-leave', this.#handleDropZoneLeave);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();

    // Clean up the drag data attributes observer.
    this.removeEventListener('dragstart', this.#handleDragStart);
    this.removeEventListener('dragend', this.#handleDragEnd);
    this.removeEventListener('drag', this.#handleDrag);
    this.removeEventListener('tp-drag-zone-enter', this.#handleDropZoneEnter);
    this.removeEventListener('tp-drag-zone-leave', this.#handleDropZoneLeave);
  }

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }

  /**
   * Accepts a drop zone and the rectangle the element animates into.
   * @param dropzone The drop zone element being accepted.
   * @param rect The bounding rectangle of the drop area; without one, the element goes back where it started.
   */
  [ACCEPT_DROP_PROP](dropzone: WeakRef<DropZoneElement>, rect: DOMRect = this.preDragData.boundingRect) {
    this.dropAccepted = true;
    this.#acceptedDropzone = dropzone;

    const { width, height, left, right, top, bottom } = rect;

    for (const prop in { width, height, left, right, top, bottom }) {
      this.style.setProperty(`--tp-drag-target-${prop}`, `${rect[prop as keyof DOMRect]}px`);
    }
  }

  /**
   * Registers a drag handle element.
   * @param handle The drag handle element to register.
   */
  [REGISTER_HANDLE_PROP](handle: DragHandleElement) {
    this.#handles.add(handle);
  }

  /**
   * Unregisters a drag handle element.
   * @param handle The drag handle element to unregister.
   */
  [UNREGISTER_HANDLE_PROP](handle: DragHandleElement) {
    this.#handles.delete(handle);
  }

  /**
   * Sets up the drag data attributes observer to monitor changes to drag-related attributes.
   * This allows the element to transfer custom data during drag-and-drop operations.
   */
  #setUpDragDataAttrs() {
    DragElement.DRAG_DATA_OBSERVER.observe(this, { attributes: true });

    for (const { name, value } of Object.values(this.attributes).filter(attr => attr.name.startsWith('data-drag-'))) {
      this.dragData[name.replace('data-drag-', '')] = value;
    }
  }

  /**
   * Handles the drag start event.
   * @param event The drag event.
   */
  #handleDragStart = (event: DragEvent) => {
    if (!this.#shouldHandleEvent(event)) return event.preventDefault();

    // Stop propagation to prevent parent draggable elements from interfering.
    event.stopPropagation();

    // Modify base event properties to prevent default behavior and set up drag image.
    event.dataTransfer?.setDragImage(DragElement.TRANSPARENT_IMAGE, 0, 0);
    event.dataTransfer!.effectAllowed = this.draggingStrategy;

    document.addEventListener('dragover', this.#preventDragOver);

    // Prepare pre-drag data and styles.
    this.#preparePreDragData(event);
    this.#prepareDraggingStyles();

    defer().then(() => {
      this.style.pointerEvents = 'none';
      this.dragging = true;

      if (this.replaceClone) {
        const clone = this.#createClone();

        this.#clone = new WeakRef(clone);
        this.parentElement!.insertBefore(clone, this.nextSibling);
      }

      this.dispatchEvent(new DragDropEvent('tp-drag-start', { dragTarget: new WeakRef(this) }, event));
    });
  };

  /**
   * Handles the drag end event.
   * @param event The drag event.
   */
  #handleDragEnd = (event: DragEvent) => {
    document.removeEventListener('dragover', this.#preventDragOver);
    this.dragend = true;

    const clear = () => {
      if (this.replaceClone) this.clone?.remove();

      this.style.pointerEvents = this.preDragData.styles.pointerEvents;
      ['--tp-drag-width', '--tp-drag-height', '--tp-drag-left', '--tp-drag-top', '--tp-drag-x', '--tp-drag-y', '--tp-drag-cx', '--tp-drag-cy'].forEach(prop => {
        this.style.removeProperty(prop);
      });
      ['width', 'height', 'left', 'right', 'top', 'bottom'].forEach(prop => {
        this.style.removeProperty(`--tp-drag-target-${prop}`);
      });

      const acceptedDropzone = this.#acceptedDropzone;
      const dropAccepted = this.dropAccepted;

      this.dragging = false;
      this.dragend = false;
      this.draggedOver = null;
      this.dropAccepted = false;
      this.#acceptedDropzone = null;

      if (dropAccepted && acceptedDropzone) {
        acceptedDropzone.deref()?.dispatchEvent(new DragDropEvent(
          'tp-dropzone-drop-end',
          { dragTarget: new WeakRef(this), dropzoneTarget: acceptedDropzone },
          event
        ));
      }

      this.dispatchEvent(new DragDropEvent('tp-drag-end', { dragTarget: new WeakRef(this) }, event));
    };

    this.updateComplete.then(() => DragElement.released(this)).then(clear);
  };

  /**
   * Resolves when the release animation of the element itself has ended: its own CSS transitions (not those
   * of its content), finished or cancelled. With nothing to animate (no transition, or it is released where it
   * already is) it resolves at once. `getAnimations()` brings the style up to date first, so the transitions
   * `[dragend]` starts are among them.
   */
  private static released(element: DragElement): Promise<unknown> {
    return Promise.allSettled(element.getAnimations()
      .filter(animation => animation instanceof CSSTransition)
      .map(animation => animation.finished));
  }

  /**
   * Handles the drag event: the element follows the pointer.
   * @param event The drag event.
   */
  #handleDrag = (event: DragEvent) => {
    this.#follow(event);
  };

  /**
   * Moves the element to the pointer of a `drag` or a document `dragover` event, whichever came last: the last
   * `drag` can be one move behind the pointer, and a `dragover` is not. An event at (0, 0) is left out: Chrome
   * sends its last `drag` at (0, 0) on some platforms, which would throw the element into the corner.
   * @param event The drag or dragover event.
   */
  #follow({ x, y }: DragEvent) {
    [{ x, y }]
      .filter(point => point.x !== 0 || point.y !== 0)
      .forEach(point => {
        this.style.setProperty('--tp-drag-cx', `${point.x}px`);
        this.style.setProperty('--tp-drag-cy', `${point.y}px`);
      });
  }

  /**
   * Handles the drop zone enter event.
   * This updates the draggedOver property to indicate which drop zone the element is currently over.
   * @param event The DragDropEvent for the drop zone enter.
   */
  #handleDropZoneEnter = (event: DragDropEvent) => {
    this.draggedOver = event.dropzoneTarget?.deref()?.name ?? '';
  };

  /**
   * Handles the drop zone leave event.
   * This clears the draggedOver property when the element leaves a drop zone.
   * @param event The DragDropEvent for the drop zone leave.
   */
  #handleDropZoneLeave = () => {
    this.draggedOver = null;
  };

  /**
   * Creates a clone of the element for dragging.
   * This clone is used to visually represent the element during drag operations.
   * @returns The cloned element.
   */
  #createClone() {
    const container = document.createElement('tp-drag-clone');

    Object.values(this.attributes)
      .filter(attr => !['dragging', 'replaceclone', 'draggable'].includes(attr.name))
      .forEach(attr => {
        container.attributes.setNamedItem(attr.cloneNode() as Attr);
      });

    this.childNodes.forEach(node => {
      container.appendChild(node.cloneNode(true));
    });

    return container;
  }

  /**
   * Prepares the pre-drag data, including the bounding rectangle and styles.
   * This data is used to restore the element's state after dragging.
   * @param event The drag event.
   */
  #preparePreDragData(event: DragEvent) {
    this.preDragData.boundingRect = this.getBoundingClientRect();
    this.preDragData.dragStartEvent = event;
    this.preDragData.styles.pointerEvents = this.style.pointerEvents;
  }

  /**
   * Prepares the styles for dragging, including the position and size of the element.
   * This is used to update the element's position during drag operations.
   */
  #prepareDraggingStyles() {
    const {
      boundingRect: { width, height, left, top },
      dragStartEvent: { x, y }
    } = this.preDragData;
    const props = { width, height, left, top, x, y };

    for (const prop in props) {
      this.style.setProperty(`--tp-drag-${prop}`, `${props[prop as keyof typeof props]}px`);
    }
  }

  /**
   * Prevents the default dragover behavior to allow custom drag-and-drop handling, and moves the element to
   * the pointer (see {@link DragElement#follow}).
   * @param event The drag event.
   */
  #preventDragOver = (event: DragEvent) => {
    event.preventDefault();
    this.#follow(event);
  };

  /**
   * Checks if the element should handle the drag event based on the target.
   * If there are no handles, it returns true to allow the event.
   * If there are handles, it checks if the event target is one of the handles.
   * @param event The drag event.
   * @returns True if the element should handle the event, false otherwise.
   */
  #shouldHandleEvent(event: DragEvent): boolean {
    if (this.disabled) return false;

    if (!this.#handles.size) return true;

    if (this.#handles.has(event.target as DragHandleElement)) return true;

    return false;
  }
}

if (!customElements.get('tp-drag')) customElements.define('tp-drag', DragElement);
