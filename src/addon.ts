import { createHooks } from "./hooks";

export class Addon {
  readonly data = {
    initialized: false,
    env: __env__,
  };

  readonly hooks = createHooks(this);
}
