/** A board of the forms demo */
export interface Board {
	id: number;
	name: string;
	collections: string[];
	links: { label: string; url: string }[];
}
