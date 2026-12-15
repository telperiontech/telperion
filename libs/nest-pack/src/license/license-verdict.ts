import type { LicenseError, LicenseStatus, LicenseTerms } from '@telperion/node-utils/license';

/** Where a service stands under its license: the status of its key, and why it may not run (`null`: it may) */
export interface LicenseVerdict<T extends LicenseTerms> {
  status: LicenseStatus<T>;
  refusal: LicenseError | null;
}
