export interface ServerSentEvent {
  type: string;
  data: string;
  lastEventId: string;
}

export interface EventStreamHandlers {
  onEvent(event: ServerSentEvent): void;
  onRetry?(ms: number): void;
  onComment?(text: string): void;
}

export class EventStreamParser {
  readonly #handlers: EventStreamHandlers;
  #buffer = "";
  #pendingCR = false;
  #data: string[] = [];
  #hasData = false;
  #type = "";
  #lastEventId = "";

  constructor(handlers: EventStreamHandlers) {
    this.#handlers = handlers;
  }

  get lastEventId(): string {
    return this.#lastEventId;
  }

  push(chunk: string): void {
    if (chunk.length === 0) return;
    let text = chunk;
    if (this.#pendingCR) {
      this.#pendingCR = false;
      if (text.startsWith("\n")) text = text.slice(1);
    }
    this.#buffer += text;

    let start = 0;
    for (let i = 0; i < this.#buffer.length; i++) {
      const c = this.#buffer.charCodeAt(i);
      if (c !== 10 && c !== 13) continue;
      const line = this.#buffer.slice(start, i);
      if (c === 13) {
        if (i + 1 === this.#buffer.length) {
          this.#pendingCR = true;
        } else if (this.#buffer.charCodeAt(i + 1) === 10) {
          i++;
        }
      }
      start = i + 1;
      this.#line(line);
    }
    this.#buffer = this.#buffer.slice(start);
  }

  /** The stream ended. An event without its closing blank line is dropped, as the spec says. */
  end(): void {
    this.#buffer = "";
    this.#pendingCR = false;
    this.#reset();
  }

  #line(line: string): void {
    if (line === "") {
      this.#dispatch();
      return;
    }
    if (line.startsWith(":")) {
      this.#handlers.onComment?.(line.slice(1).replace(/^ /, ""));
      return;
    }
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    let value = colon < 0 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);

    switch (field) {
      case "event":
        this.#type = value;
        break;
      case "data":
        this.#data.push(value);
        this.#hasData = true;
        break;
      case "id":
        if (!value.includes("\0")) this.#lastEventId = value;
        break;
      case "retry":
        if (/^\d+$/.test(value)) this.#handlers.onRetry?.(Number(value));
        break;
      default:
        break;
    }
  }

  #dispatch(): void {
    if (this.#hasData) {
      this.#handlers.onEvent({
        type: this.#type || "message",
        data: this.#data.join("\n"),
        lastEventId: this.#lastEventId,
      });
    }
    this.#reset();
  }

  #reset(): void {
    this.#data = [];
    this.#hasData = false;
    this.#type = "";
  }
}
