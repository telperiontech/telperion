/** A book of the fetch demo's catalog */
export interface Book {
	id: number;
	title: string;
	author: string;
}

/** The catalog the fetch demo searches: public domain classics */
export const BOOKS: readonly Book[] = [
	{ id: 1, title: 'Pride and Prejudice', author: 'Jane Austen' },
	{ id: 2, title: 'Moby-Dick', author: 'Herman Melville' },
	{ id: 3, title: 'Frankenstein', author: 'Mary Shelley' },
	{ id: 4, title: 'The Time Machine', author: 'H. G. Wells' },
	{ id: 5, title: 'Middlemarch', author: 'George Eliot' },
	{ id: 6, title: 'Dracula', author: 'Bram Stoker' },
	{ id: 7, title: 'The Odyssey', author: 'Homer' },
	{ id: 8, title: 'War and Peace', author: 'Leo Tolstoy' },
	{ id: 9, title: 'Don Quixote', author: 'Miguel de Cervantes' },
	{ id: 10, title: 'The Picture of Dorian Gray', author: 'Oscar Wilde' },
	{ id: 11, title: 'Jane Eyre', author: 'Charlotte Brontë' },
	{ id: 12, title: 'Treasure Island', author: 'Robert Louis Stevenson' },
];
