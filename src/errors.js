// An error whose message is meant for the clerk to read.
export class Refuse extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
export const refuse = (status, message, extra) => { throw new Refuse(status, message, extra); };
