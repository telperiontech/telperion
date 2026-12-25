export interface Progress {
	percent: number;
	found: number;
}

export function isPrime(value: number): boolean {
	if (value < 2) return false;

	for (let divisor = 2; divisor * divisor <= value; divisor++) {
		if (value % divisor === 0) return false;
	}

	return true;
}

/** Counts the primes from `from` to `to`, both included. */
export function countPrimes(from: number, to: number): number {
	let found = 0;

	for (let value = from; value <= to; value++) found += Number(isPrime(value));

	return found;
}
