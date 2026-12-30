/** A remote needs a version of the contract that the shell does not serve: one of the two is too old for the other */
export class MfeContractError extends Error {
  override readonly name = 'MfeContractError';

  /**
   * @param contract The version the remote needs
   * @param served The versions the shell serves
   */
  constructor(readonly contract: number, readonly served: readonly number[]) {
    super(`The remote needs version ${contract} of the contract, and the shell serves ${served.join(', ')}`);
  }
}

/** A remote was not up in time */
export class MfeTimeoutError extends Error {
  override readonly name = 'MfeTimeoutError';

  /** @param timeLimit The time it had, in milliseconds */
  constructor(readonly timeLimit: number) {
    super(`The remote was not up within ${timeLimit / 1000} s`);
  }
}

/** A stylesheet of a remote did not load */
export class MfeStylesError extends Error {
  override readonly name = 'MfeStylesError';

  constructor(readonly url: string) {
    super(`Could not load the stylesheet ${url}`);
  }
}
