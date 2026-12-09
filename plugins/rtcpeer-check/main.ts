/**
 * Checks the `rtcpeer` skill against the live rtcpeer documentation, which is its source of truth.
 * The skill copies only a few lines; this finds where it has drifted:
 *   - every documentation URL in SKILL.md answers 200;
 *   - every page listed in llms.txt is linked from SKILL.md (a new docs page needs a row);
 *   - inside `<!-- verbatim:start -->` / `<!-- verbatim:end -->`, every bold span and every
 *     non-empty line of a fenced code block occurs in llms-full.txt;
 *   - every section named in double quotes ("React") is a heading in llms-full.txt.
 *
 * Usage: node -r @swc-node/register plugins/rtcpeer-check/main.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const site = 'https://rtcpeer.telperion.tr';
const skillPath = join(__dirname, '../rtcpeer/skills/rtcpeer/SKILL.md');

const skill = readFileSync(skillPath, 'utf8');
const unique = (values: string[]) => [...new Set(values)];
const matches = (text: string, pattern: RegExp, group = 1) => [...text.matchAll(pattern)].map((match) => match[group]);

const fetchText = (url: string) =>
	fetch(url).then((response) => ({ url, status: response.status, text: response.ok ? response.text() : Promise.resolve('') }));

const skillUrls = unique(matches(skill, /(https:\/\/rtcpeer\.telperion\.tr[^\s)|`"]*)/g)).map((url) => url.replace(/[.,]$/, ''));
const verbatim = matches(skill, /<!-- verbatim:start[^>]*-->([\s\S]*?)<!-- verbatim:end -->/g).join('\n');
const verbatimNeedles = [
	...matches(verbatim, /\*\*(.+?)\*\*/g),
	...matches(verbatim, /```[a-z]*\n([\s\S]*?)```/g).flatMap((block) => block.split('\n')),
]
	.map((line) => line.trim())
	.filter(Boolean);
const quotedSections = unique(matches(skill, /"([^"\n]+)"/g)).filter((text) => !/[\\$/]/.test(text));

async function main() {
	const [index, full, ...pages] = await Promise.all([
		fetchText(`${site}/llms.txt`),
		fetchText(`${site}/llms-full.txt`),
		...skillUrls.map(fetchText),
	]);
	const [indexText, fullText] = await Promise.all([index.text, full.text]);
	const headings = new Set(matches(fullText, /^#{1,6} (.+)$/gm).map((heading) => heading.trim()));
	const listedPages = unique(matches(indexText, /\((https:\/\/rtcpeer\.telperion\.tr[^)]*\.(?:md|txt))\)/g));

	const problems = [
		...[index, full].filter((page) => page.status !== 200).map((page) => `${page.url} answered ${page.status}`),
		...pages.filter((page) => page.status !== 200).map((page) => `linked page ${page.url} answered ${page.status}`),
		...listedPages.filter((url) => !skillUrls.includes(url)).map((url) => `llms.txt lists ${url}, SKILL.md does not link it`),
		...verbatimNeedles.filter((needle) => !fullText.includes(needle)).map((needle) => `copied text not in llms-full.txt: ${needle}`),
		...quotedSections.filter((section) => !headings.has(section)).map((section) => `section "${section}" is not a heading in llms-full.txt`),
	];

	console.log(
		`rtcpeer skill: ${skillUrls.length} links, ${listedPages.length} pages in llms.txt, ${verbatimNeedles.length} copied lines, ${quotedSections.length} named sections`,
	);
	problems.forEach((problem) => console.error(`drift: ${problem}`));
	process.exitCode = problems.length ? 1 : 0;
}

main().catch((error: unknown) => {
	console.error(error);
	process.exitCode = 1;
});
