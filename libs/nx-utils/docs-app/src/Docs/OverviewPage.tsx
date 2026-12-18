import { CodeBlock, CodeLine } from '@osw/docs';
import { useApiDocs } from '@osw/api';
import { GUIDE_CATALOG } from './guides/catalog';

/** A library's release targets, as every @telperion package declares them */
const pipeline = `{
  "targets": {
    "build": {
      "executor": "@telperion/nx-utils:ts-builder",
      "outputs": ["{options.outputPath}"],
      "options": {
        "tsConfigPath": "libs/my-lib/tsconfig.lib.json",
        "outputPath": "dist/libs/my-lib"
      }
    },
    "publish/prepare/copy": {
      "executor": "@telperion/nx-utils:copy",
      "options": {
        "input": ["libs/my-lib/README.md", "libs/my-lib/LICENSE"],
        "output": "dist/libs/my-lib"
      }
    },
    "publish/prepare/fill-package-json": {
      "executor": "@telperion/nx-utils:fill-package-json",
      "options": { "outputPath": "dist/libs/my-lib" }
    },
    "publish/verify-exports": {
      "executor": "@telperion/nx-utils:verify-exports",
      "options": { "outputPath": "dist/libs/my-lib" }
    },
    "publish/verify-file-names": {
      "executor": "@telperion/nx-utils:verify-file-names",
      "options": { "outputPath": "dist/libs/my-lib" }
    }
  }
}`;
/** The executor guides, without the migration guide */
const EXECUTOR_GUIDES = GUIDE_CATALOG.filter((guide) => guide.executors.length);

export function OverviewPage() {
	const { model, guidePath } = useApiDocs();

	return (
		<div className="max-w-4xl">
			<header>
				<p className="font-mono text-sm font-semibold text-secondary-600">{model.packageName}</p>
				<h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Nx executors for building and releasing libraries</h1>
				<p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-660">
					A Rollup library builder, a package.json writer with a spec-correct exports map, checks that stop a broken release before
					it reaches npm, and runners for parallel, watched and per-platform commands. Every @telperion package is built and
					published with them.
				</p>
				<CodeLine code={`pnpm add -D ${model.packageName}`} language="sh" prompt="$" className="mt-6 max-w-md bg-neutral-10" />
				<p className="mt-3 max-w-2xl text-sm text-neutral-550">
					Coming from 1.x or <span className="font-mono">@thalesrc/nx-utils</span>? Read{' '}
					<a href={guidePath('migrating-to-2')} className="font-medium text-secondary-660 hover:underline">Migrating to 2.0</a>.
				</p>
			</header>

			<section aria-labelledby="pipeline" className="mt-12">
				<h2 id="pipeline" className="text-lg font-semibold tracking-tight">A library's release in project.json</h2>
				<p className="mt-1 text-sm text-neutral-660">
					Build, complete the package, then check it: <span className="font-mono">publish/prepare</span> runs these in order before{' '}
					<span className="font-mono">npm publish</span>.
				</p>
				<CodeBlock code={pipeline} language="json" className="mt-4" />
			</section>

			<section aria-labelledby="executors" className="mt-12">
				<h2 id="executors" className="text-lg font-semibold tracking-tight">Executors</h2>
				<ul className="mt-4 divide-y divide-neutral-40 rounded-lg border border-neutral-40">
					{EXECUTOR_GUIDES.map((guide) => (
						<li key={guide.id} className="px-4 py-3">
							<a href={guidePath(guide.id)} className="font-mono text-sm font-medium text-secondary-660 hover:underline">{guide.title}</a>
							<p className="mt-1 text-sm text-neutral-660">{guide.summary}</p>
						</li>
					))}
				</ul>
			</section>
		</div>
	);
}
