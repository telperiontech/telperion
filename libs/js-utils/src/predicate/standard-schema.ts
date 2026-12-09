/**
 * #### Standard Schema v1
 *
 * The interface of the Standard Schema specification (https://standardschema.dev), which validation libraries
 * (valibot, zod, ArkType, …) and their consumers share. Declared here, as the specification asks, so no dependency is
 * needed.
 *
 * @template Input What the schema accepts
 * @template Output What a successful validation gives
 */
export interface StandardSchemaV1<Input = unknown, Output = Input> {
  readonly '~standard': StandardSchemaV1.Props<Input, Output>;
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the specification's own layout
export declare namespace StandardSchemaV1 {
  /** The properties of a schema */
  export interface Props<Input = unknown, Output = Input> {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => Result<Output> | Promise<Result<Output>>;
    readonly types?: Types<Input, Output> | undefined;
  }

  /** The result of a validation */
  export type Result<Output> = SuccessResult<Output> | FailureResult;

  /** A valid value */
  export interface SuccessResult<Output> {
    readonly value: Output;
    readonly issues?: undefined;
  }

  /** Why a value is not valid */
  export interface FailureResult {
    readonly issues: readonly Issue[];
  }

  /** One reason a value is not valid */
  export interface Issue {
    readonly message: string;
    readonly path?: readonly (PropertyKey | PathSegment)[] | undefined;
  }

  /** A segment of the path of an issue */
  export interface PathSegment {
    readonly key: PropertyKey;
  }

  /** The types a schema accepts and gives */
  export interface Types<Input = unknown, Output = Input> {
    readonly input: Input;
    readonly output: Output;
  }
}
