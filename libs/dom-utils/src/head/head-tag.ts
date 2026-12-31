/**
 * An element of a page's `<head>` as plain data, made by {@link headTags}
 */
export interface HeadTag {
  readonly tag: 'title' | 'meta' | 'link' | 'script';
  readonly attrs: Readonly<Record<string, string>>;
  /** The text of a `<title>`, or the JSON of a `<script>`, which is safe to put in one as it is */
  readonly text?: string;
}
