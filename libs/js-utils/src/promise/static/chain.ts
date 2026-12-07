import { chain } from "@telperion/js-utils/promise/chain";

declare global {
  export interface PromiseConstructor {
    /**
     * #### Chain
     * Runs steps one after another, each receiving the previous step's value (a fold starting from `seed`).
     * Without a seed, the steps run in order and the result is the last step's value.
     */
    chain: typeof chain;
  }
}

Promise.chain = chain;
